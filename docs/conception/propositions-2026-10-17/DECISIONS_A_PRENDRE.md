# Décisions à prendre par le propriétaire — 2026-10-17

Ce document regroupe les questions que la coordination ne peut pas trancher : choix métier, règles d'accès,
portée de la synchronisation. **Rien n'y est décidé.** Chaque question donne les options et une recommandation [P]
de la fiche qui la pose ; « bloque » dit ce qui attend la réponse. Les fiches complètes sont dans ce dossier.

Pour répondre, il suffit de citer le code et la lettre de l'option (par exemple « D-SD-0 : A »). Une réponse est
inscrite ensuite dans `docs/DECISIONS.md` par la coordination.

## 1. Questions nées des intégrations du 2026-10-17

### I-1

Synchronisation des capacités (T6) intégrée avant la réponse à D-SD-0. La fiche `sync-documents` fait de D-SD-0 un préalable à l'intégration de T6 ; la coordination l'a intégrée le 2026-10-17 (`5b755ca9`) sans relever cette condition.

- A. Garder T6 (cohérent avec D-SD-0 = A ou C incluant les capacités)
- B. Retirer T6 (`git revert 5b755ca9`) : les capacités redeviennent propres à chaque poste, ce qui est cohérent avec D-SD-0 = B

Recommandation : Répondre d'abord à D-SD-0 ; garder T6 si la réponse est A. Bloque : maintien de T6.

### I-2

Report d'un écart d'un document dans la fiche du projet : il exige désormais « Lire un projet » en plus de « Modifier un projet » (option prudente du chantier `fuites-preparation-divergences`). Le compte garde la modification directe de la fiche.

- A. Garder (prudent)
- B. Revenir à « Modifier un projet » seul (le compte apprend alors si la fiche vaut encore la valeur du document)

Recommandation : A. Bloque : rien d'autre.

### I-3

Statut d'un projet servi à un lecteur partiel (liste des projets) : le vrai statut (actif, clôturé, archivé) est gardé, car le filtre par onglet le révèle déjà.

- A. Garder le vrai statut
- B. Le masquer (statut neutre « actif », filtre adapté)

Recommandation : A. Bloque : rien d'autre.

### I-4

Capacités, mode individuel : une nouvelle saisie de la même valeur par l'API (l'écran garde le bouton inactif) change l'heure et l'auteur de la capacité, sans historique.

- A. Accepter cette limite
- B. Exiger qu'en mode individuel rien ne change (le module finance devra lire le mode de l'espace)

Recommandation : A. Bloque : rien d'autre.

### I-5

Capacités, équipe : une saisie égale à la valeur du point, faite pendant qu'un autre poste écrit la même capacité, est refusée sans conflit à arbitrer (« refusée par le point », aucun arbitrage nécessaire) ; les postes convergent.

- A. Garder ce refus silencieux
- B. Le présenter comme un conflit à prendre en compte

Recommandation : A. Bloque : rien d'autre.

### I-6

Travail non accepté d'un projet perdu au réalignement (pièce jointe, version en attente) : provisoirement non reporté, compté au bilan. C'est la décision D-SD-9 ci-dessous ; le comportement provisoire est en place depuis le 2026-10-17.

- Voir D-SD-9

Recommandation : Voir D-SD-9. Bloque : D-SD-9.

## 2. Documents, versions et autres données synchronisés (UC-42) — fiche [`sync-documents.md`](sync-documents.md) (non approuvée, défauts restants en annexe de la fiche)

### D-SD-0

STATUS.md:96 : synchroniser documents, finances, portefeuille, imports et packs, ou écrire une limite ? Lire R-03 (« le même espace depuis plusieurs ordinateurs ») comme suffisant est une interprétation.

- A. Oui, les cinq, avec les limites des autres décisions
- B. Documents seulement ; limite écrite pour les quatre autres
- C. Liste au cas par cas

Recommandation [P] : A : lecture la plus fidèle de « le même espace »

Bloque : intégration de T6, T3 à T5, T3v, T7, T8

### D-SD-1

Numéro d'une version créée sur un poste en équipe, surtout hors ligne

- A. Version en attente sans numéro jusqu'au point ; numéro dans l'ordre du point
- B. Numéro local immédiat, qui peut changer en concurrence
- C. Connexion au point exigée pour enregistrer une version

Recommandation [P] : A

Bloque : T3

### D-SD-2

Compte en accès partiel (Q-10) qui lit un document : reçoit-il le fichier ?

- A. Non, objet visible seulement
- B. Oui, à la demande, lecture seule
- C. Oui, d'office

Recommandation [P] : B en T5 ; A jusque-là

Bloque : T5

### D-SD-3

Import en équipe au-delà de 4 Mio par opération

- A. Refus expliqué, découpage proposé
- B. Découpage automatique
- C. Import non synchronisé, limite écrite

Recommandation [P] : A

Bloque : T8

### D-SD-4

Espaces d'équipe existants : documents et imports restés locaux

- A. « Envoyer à l'équipe »
- B. Envoi automatique à la mise à jour
- C. Aucun traitement, limite écrite

Recommandation [P] : Confirmer d'abord qu'aucun espace réel n'existe ; si c'est le cas, C, sinon A

Bloque : T3 (reprise)

### D-SD-5

Borne d'une version en équipe

- A. 50 Mo
- B. Plus haut en usage seul, jamais synchronisée au-delà de 128 Mio

Recommandation [P] : A

Bloque : T3 si B

### D-SD-6

Version à contenu actif reçue d'un autre membre

- A. Avertissement avant la première ouverture sur ce poste
- B. Rien de plus

Recommandation [P] : A

Bloque : T3b

### D-SD-7

Deux personnes modifient le même document

- A. Aucune réservation : deux versions parallèles signalées
- B. Réservation facultative, jamais bloquante hors ligne

Recommandation [P] : A ; B plus tard

Bloque : aucune tranche

### D-SD-8

Invité d'une réunion qui a produit un document : reçoit-il le fichier ? Le texte du propriétaire ne cite que « décisions et actions ».

- A. Oui, en lecture seule
- B. Non ; documents.* retirées de GUEST_READ_METHODS
- C. Comme B, sans retirer les méthodes

Recommandation [P] : A

Bloque : T5

### D-SD-9

Travail fait sur ce poste et pas encore accepté par le point. Cas 1 : projet dont l'accès est perdu (copie modifiée, version en attente, pièce jointe en attente). Cas 2 : document créé sur ce poste puis refusé par le point (projet clôturé ou droit retiré). Le chantier T1b retire aujourd'hui les contenus, en « comportement provisoire ».

- A. Gardés dans un dossier de récupération propre au poste, présentés, exportables et effaçables par la personne
- B. Effacés, en le disant au bilan
- C. Export proposé, puis effacement ; gardés jusqu'au choix de la personne

Recommandation [P] : A ; en attendant la réponse, aucun retrait nouveau, et un document refusé reste marqué « non synchronisé »

Bloque : T3c ; T1b si la coordination fait retirer les contenus

### D-SD-10

Modèle private (modèle de travail de l'utilisateur) en équipe

- A. Reste sur le poste de son auteur
- B. Synchronisé aux comptes qui lisent les modèles, libellé « hors bibliothèque »
- C. Synchronisé, montré à son seul auteur (proche du schéma refusé en R-48)

Recommandation [P] : B

Bloque : T4

### D-SD-11

Fichier source d'un import (base Access ou ODB entière possible) en équipe

- A. Propre au poste qui importe ; seules les lignes validées voyagent
- B. Envoyé, avec avertissement
- C. Seule la table importée voyage, en CSV

Recommandation [P] : A : minimisation

Bloque : T8

### D-SD-12

Nouvelle version ou publication d'un modèle hors ligne. Sous les deux options, publication et abandon ne sont écrits sur le poste qu'au retour du point (R-ECR-5).

- A. Comme les documents : en attente, numéro au point, versions parallèles
- B. Connexion au point exigée

Recommandation [P] : B : action rare d'administration, avec un précédent écrit

Bloque : T4

### D-SD-13

Une validation (état « terminé ») faite pendant qu'une version arrive d'un autre poste : quelle version est validée ? Lire UC-27 comme « la validation couvre ce que la personne avait reçu » est une interprétation.

- A. Le point refuse et la personne revalide en connaissance de cause
- B. Le point accepte la version en place, sans signal
- C. Limite écrite : calcul par poste, divergence signalée
- D. C maintenant, puis A

Recommandation [P] : A ; D si les documents en équipe sont voulus plus tôt

Bloque : T3, T3v

Tranches qui ne dépendent d'aucune décision ouverte (d'après la fiche) :

- T1b (chantier realign-magasin-sauvegardes), à condition de garder les contenus du travail non envoyé ; s'il les retire, il attend D-SD-9
- T0 (heure d'opération, operation_id, contrat capturing)
- T0k (implémentation de CaptureHook.journals)
- T0r (écritures refusées et rejeu reçu : mécanisme commun et noyau ; corrige pc1 et pc2)
- T2 (copie de travail propre au poste)
- T3a (dépôt d'un écrivain limité ; choix technique de K)
- T6r (rôles de projet convergents)
- T9 (interface ; confirmation technique de K et U)

## 3. Visibilité par vue, par champ et lecteurs partiels (UC-08, UC-36) — fiche [`uc08-visibilite.md`](uc08-visibilite.md) (non approuvée, défauts restants en annexe de la fiche)

### D-UC08-7 (question 1)

Une personne lit les réunions d'un projet, sans être invitée et sans lire ses actions ni ses décisions. Que voit-elle de ce que la réunion a créé ou modifié ?

Quatre endroits montrent ces éléments :
- la liste des éléments créés ;
- les propositions examinées ;
- le compte rendu, préparé avec l'état actuel des éléments ;
- l'historique.

Vos décisions pour l'invité, mot pour mot :
- Q-14 : « le compte rendu entier » ; « il voit aussi les décisions et actions créées par la réunion dans le projet » ;
- 10A : « règles de masquage appliquées à l'invité » ; puis « on envoie le compte rendu ».

Aucun texte ne vise une personne qui lit la réunion par un rôle.

- (a) Comme l'invité qui lit une partie du projet. La liste suit ses droits. Dans les propositions et l'historique, un élément qu'elle ne lit pas apparaît sans titre, sans champs ni référence. Le compte rendu lui est remis tel quel : il nomme ces éléments.
- (b) Ce qui est écrit en réunion appartient à la réunion. La liste suit ses droits. Propositions, compte rendu et historique lui sont remis tels quels. C'est l'état du correctif en cours.
- (c) Refus par défaut, compte rendu compris. Comme (a), mais le compte rendu n'est remis qu'à qui lit tout le projet. Elle en reçoit donc moins qu'un invité partiel.
- (d) Comme l'invité sans droit. Elle voit tout et peut ouvrir les éléments créés. Cela revient sur le filtre du correctif en cours.

Recommandation [P] : (a). C'est votre règle pour l'invité partiel, appliquée au public le plus proche. Elle garde le compte rendu, que vous avez voulu envoyer même à l'invité partiel. Choisissez (b) si, pour vous, ce qui est écrit pendant la réunion appartient à la réunion.

Bloque : Aucune tranche de cette fiche. La réponse fixe la règle du chantier proposé fuites-historique. L'option (d) demande une tranche de plus. En attendant, la coordination applique (a) à titre provisoire (R-42).

### D-UC08-7 (question 2)

Une personne écrit la réunion et prépare son compte rendu, sans lire tous les éléments que ce compte rendu reprend. Que lui montre la préparation ?

Faits :
- la préparation relit l'état actuel de chaque élément créé ou modifié par la réunion ;
- elle reste possible tant que le projet est actif et que la réunion n'est pas annulée, même après la tenue et la publication ;
- le brouillon ainsi refait est ensuite remis à tous les lecteurs de la réunion et à tous les invités.

Aucun texte ne vise ce cas. Cette question est indépendante de la question 1.

- (R1) Comme aujourd'hui : elle voit l'état actuel de tous les éléments, à tout moment.
- (R2) Préparation réservée à qui lit tous les éléments repris ; sinon, refus expliqué. Elle peut encore modifier et publier le brouillon existant.
- (R3) Préparation permise. Un élément qu'elle ne lit pas est écrit tel que proposé, sans référence. Le compte rendu peut alors dire autre chose que la décision prise (titre proposé à la place du titre retenu).

Recommandation [P] : (R2). Elle suit votre règle « Refus par défaut pour un accès non accordé » (R-21), sans produire un compte rendu inexact comme (R3). Choisissez (R1) si un rédacteur de réunion doit pouvoir préparer seul le compte rendu, quels que soient ses droits sur les éléments.

Bloque : Aucune tranche sans décision. La tranche T7 n'existe que si la réponse est R2 ou R3. La ligne D1 de l'essai partagé fige aujourd'hui R1 ; elle est à revoir selon la réponse.

### D-UC08-8

Une personne lit la réunion, pas un élément existant qu'elle cite. Que voit-elle de cet élément, quand il est repris à l'ordre du jour ou visé par une proposition de modification ?

Faits :
- le titre d'un point repris figure dans la liste des points, dans les réponses de l'ordre du jour, dans l'historique, et dans les sections « Ordre du jour », « Faits » et « Points incertains » du compte rendu ;
- une proposition de modification porte les valeurs actuelles de l'élément, son titre, sa révision et un indicateur « périmée », qui change quand l'élément change.

Vos décisions pour l'invité : Q-3 « un intitulé neutre » ; Q-21 « Q-21 b » (compte rendu tel quel).

- (a) Comme l'invité. Intitulé neutre dans la liste, dans les réponses et dans l'historique. Pour une proposition de modification, valeurs, titre, révision et indicateur « périmée » sont masqués. Le compte rendu reste tel quel.
- (b) Titre visible : le point et la proposition font partie de la réunion. Elle ne lit pas l'élément lui-même.

Recommandation [P] : (a), votre règle pour l'invité. Limite à savoir : un titre repris dans le compte rendu reste lisible, comme pour l'invité.

Bloque : La tranche T1c n'en dépend que si la coordination ne retient pas (a) comme état provisoire (C-6). La réponse fixe la règle de fuites-historique pour ces citations.

### D-UC08-2

Sur le poste qui détient le projet, une personne qui n'en lit qu'une partie peut-elle modifier ce que ses droits lui permettent ?

Votre décision Q-10 dit, pour son propre poste : « (ii) seulement sa partie, en lecture seule ». Aujourd'hui, sur le poste détenteur, le noyau accepte ces modifications.

- (a1) Lecture seule à l'écran seulement : c'est un masquage, pas une protection (R-51).
- (a2) Lecture seule imposée par le noyau, sur tout poste.
- (b) Selon ses droits sur le poste détenteur ; Q-10 reste valable pour son propre poste.

Recommandation [P] : (b). Si vous voulez la lecture seule partout, préférez (a2) à (a1).

Bloque : Les boutons d'écriture de T1b. La tranche T2c (seulement si b).

### D-UC08-3

Quand votre compte ne peut certainement pas modifier un élément, que montre l'écran ? Pour le menu, vous avez décidé (R-51) : « absente de son menu, toujours accessible dans « Toutes les rubriques » avec le refus expliqué ».

- (a) Comme aujourd'hui : tout est proposé ; le refus est expliqué après coup et inscrit.
- (b) Fiche en lecture seule avec une note ; boutons visibles mais inactifs, avec la raison.
- (c) Comme le menu : boutons absents, avec une note.

Recommandation [P] : (b). (c) si vous préférez la règle du menu. (a) ne demande aucun travail.

Bloque : Les tranches T2a et T2b.

### D-UC08-5

Voulez-vous des droits par champ ? Votre texte R-21 dit « prévoir toutes les possibilités », et sa concrétisation cite « portées espace/projet/objet et règles explicites ». UC-08 cite « visibilité ».

- (A) Non : la limite est écrite.
- (B) Pour la modification seulement (travail très lourd, XL).
- (C) Pour la lecture et la modification (XXL).
- (D) Des champs « confidentiels » déclarés dans la méthode.

Recommandation [P] : Trancher d'abord la lecture de vos textes. Si oui : (B). Sinon : (A). (C) et (D) sont déconseillées (R-51).

Bloque : Les tranches T4 et T5.

### D-UC08-6

Voulez-vous réserver des vues à certains rôles ? UC-08 nomme l'acteur « Administrateur : composer formulaires, écrans, vues et tableaux de bord » et cite « visibilité ».

- (A) Non : une vue n'est masquée que quand aucun de ses types n'est lisible.
- (B) La méthode déclare les rôles de chaque vue.
- (B') Une capacité « voir la vue » pour chaque vue.
- (C) Chacun masque ce qu'il veut.

Recommandation [P] : (A) maintenant, compatible avec (B') plus tard.

Bloque : Les tranches T3 et T6.

Tranches qui ne dépendent d'aucune décision ouverte (d'après la fiche) :

- T0

## 4. Familles de connecteurs (UC-39) — fiche [`connecteurs-familles.md`](connecteurs-familles.md) (non approuvée, défauts restants en annexe de la fiche)

### D-CF-1

Pour la sortie, un connecteur essayé dans l'application assemblée contre un serveur simulé est-il « vérifié » ? DELIVERY_PLAN.md:5 dit « Un écran, une maquette, une API isolée ou un test simulé ne suffisent pas » ; R-26 dit « pas de credential nécessaire pour commencer la conception et les tests sur serveurs simulés ».

- A. Serveur simulé + application assemblée + recette Windows
- B. A, plus un essai sur un logiciel serveur réel installé par l'équipe, sans compte chez un tiers
- C. A, plus un essai sur un compte d'essai chez l'éditeur (données fictives)
- D. Liste fixée connecteur par connecteur

Recommandation [P] : B pour les standards et les outils hébergeables ; C seulement pour un outil sans version hébergeable

Bloque : CF9 ; statut « vérifié » d'UC-39

### D-CF-2

Outil prioritaire pour la famille Connaissance

- Confluence
- MediaWiki
- XWiki
- Notion
- Pages Markdown sur WebDAV

Recommandation [P] : L'outil réellement employé par les premiers utilisateurs ; à défaut Confluence, puis MediaWiki

Bloque : CF4

### D-CF-3

Outil prioritaire pour Développement et gestion de projet par API

- GitLab
- GitHub
- Gitea/Forgejo
- Jira en plus
- Git seul (CF7)

Recommandation [P] : GitLab d'abord, GitHub ensuite ; Jira si employé

Bloque : CF1b, CF2, CF7

### D-CF-4

OAuth : qui enregistre les applications (client_id) chez Microsoft, Google, Atlassian ?

- A. Le propriétaire
- B. Chaque organisation saisit son client_id
- C. Pas d'OAuth pour la sortie

Recommandation [P] : B, conception compatible avec A ; aucun coût engagé sans accord

Bloque : CF5, CF5b, CF6

### D-CF-5

Sens des échanges visibles

- Tickets et contacts : lecture seule, ou deux sens
- Comptes rendus : publication seule, ou lecture aussi

Recommandation [P] : Lecture seule pour les tickets et les contacts ; publication seule pour le wiki

Bloque : CF4 et toute écriture vers un outil

### D-CF-6

Connecteurs en mode équipe. Faits corrigés : écritures locales, perdues au réalignement ; même objet sous deux références selon le poste. Quatre chemins d'écrasement dans le code actuel : après réalignement (H1, C) ; référence qui désigne ici un autre objet (P, Q) ; référence inconnue ici, réécrite en croix (U6, U7) ; première synchronisation (PP6). Les chemins 2 et 3 existent aussi entre deux espaces (E6, EU7, X7). CF-E1a v7 ferme les chemins 1 à 3 dans les sondes.

- A. Limite écrite et affichée (CF-E0, CF-E1a, CF-E1b)
- B. Écritures répliquées (CF8) avant la sortie, références données par le point
- C. En équipe avec un point : application, comptes de messagerie et propositions refusés

Recommandation [P] : B avant la sortie ; CF-E0, CF-E1a, CF-E1b d'ici là

Bloque : CF8

### D-CF-7

Contacts et annuaires (famille ajoutée par la coordination, absente de R-26)

- CardDAV et LDAP
- CardDAV seulement
- Non

Recommandation [P] : CardDAV seulement ; LDAP après la sortie

Bloque : CF3

### D-CF-8

Publication vers le wiki interrompue

- A. Tout ou rien
- B. Page par page, trace exacte, reprise sans doublon

Recommandation [P] : B

Bloque : CF4

### D-CF-9

Conditions des essais sur services réels (si D-CF-1 = B ou C)

- Serveurs installés par l'équipe
- Comptes d'essai fournis par le propriétaire
- Données fictives seulement, aucun coût

Recommandation [P] : Serveurs de l'équipe (B) ou comptes d'essai du propriétaire (C) ; données fictives ; une session consignée par connecteur

Bloque : CF9

### D-CF-10

« standards et modules ajoutables sans modifier le cœur » (R-26) : par quelle voie pour la sortie ?

- A. Descripteurs fournis avec l'application seulement
- B. A, plus des descripteurs apportés par une extension déclarative
- C. Connecteurs apportés par une extension à code (bloqué sous Windows sans X4)
- D. B pour la sortie, C après X4

Recommandation [P] : D

Bloque : CF-X

### D-CF-11

État affiché d'un descripteur apporté par une extension

- A. Profil simulé joint, rejoué à l'installation ; état distinct, activable
- B. « Conçu » jusqu'à un test de connexion réussi, tracé
- C. Jamais activable

Recommandation [P] : A, origine et signature affichées ; B en complément

Bloque : CF-X

### D-CF-12

Valeurs reçues d'une source : la trace immuable et la base des liens les gardent, sans moyen de les retirer (R-14 : « aucune purge automatique sans choix explicite »).

- A. Garder et le dire
- B. Trace sans valeurs pour les sources entrantes
- B2. B, plus la base des liens en empreinte
- C. B2, plus une purge explicite et tracée
- Portée S1 (sources nouvelles) ou S2 (aussi l'existant)

Recommandation [P] : B2, portée S1 ; aucune source entrante activable avant la décision

Bloque : CF-T, CF1b, CF3, CF6, CF7

Tranches qui ne dépendent d'aucune décision ouverte (d'après la fiche) :

- CF-E1a — rapprochement sûr et références uniques : R1 à R6, dont R3 b, R3 c et R3 d (nouveau) ; R4 et R5 bornés ; raisons de la politique ; décision link (1,0–1,4)
- CF-E0 — affichage factuel : bandeau d'équipe (phrase du tableur corrigée) et lignes signalées dans SyncPanel.tsx et ConnectionAccess.tsx (0,6–0,9)
- CF-E1b — cible d'accès des connexions après réalignement, gardée par CF-E1a ; à rejouer après fuites-historique-listes et realign-copie-chaque-cycle (0,2–0,4)
- CF0 — contrats additifs, règle d'usage, barrière de version (choix de coordination) (0,8–1,2)
- CF1a — moteur des sources entrantes réseau (2,7–3,7)
- CF-R — proxy et certificats du système (0,8–1,5)

## 5. Assistants Projet et Administration (UC-41) — fiche [`assistants-projet-admin.md`](assistants-projet-admin.md) (approuvée)

### D1

Que fait l'assistant Projet ?

- A : questions sourcées et point seulement
- B : A + propositions de création d'objets
- C : B + propositions de modification et de changement d'état
- D : C + plusieurs projets (portefeuille)

Recommandation [P] : B d'abord, C ensuite, D exclue

Bloque : T9 (B), T10 (C)

### D2

Que fait l'assistant Administration ?

- A : questions sur la configuration des méthodes
- B : A + proposition de modification d'un brouillon de méthode, appliquée par la personne
- C : B + comptes, rôles et droits
- D : C + journal
- E : aide à partir du guide, combinable

Recommandation [P] : B + E ; C et D non retenus en V1. Chaque tâche ajoutée demande un nouvel accord pour elle seule.

Bloque : T11 (B), T12 (E), T13 (C, D)

### D3

Quelles données du projet sont cochées par défaut ?

- A : références, titres, états, phase, dates ; texte long, personnes et montants seulement s'ils sont cochés
- B : tous les champs lisibles
- C : A + champs jamais envoyables fixés par le responsable de l'espace

Recommandation [P] : A ; C plus tard si une organisation le demande

Bloque : T5 (cases), T15 (C)

### D4

Les réponses sont-elles gardées ?

- A : gardées sur le poste, visibles et effaçables par leur seul auteur. Elles figurent dans les sauvegardes et l'export complet. Trois cas à connaître : les réponses d'un compte désactivé ne sont visibles par personne, sauf s'il est réactivé ; celles d'un autre profil d'avant le passage en équipe ne sont visibles par personne ; la séparation entre comptes ne vaut que si les comptes ont un code, facultatif.
- B : non gardées, affichées pendant la session
- C : A + durée de conservation réglée par le responsable de l'espace (modèle R-31)

Recommandation [P] : A

Bloque : T6, l'affichage de T5 et T7, la migration providers.0004_answers, la forme de D8 (A ou A')

### D5

Mode équipe et copies : (a) propositions de l'assistant Projet en équipe ; (b) copies partielles reçues

- (a) A : brouillons puis « Publier dans l'équipe » par une méthode captée dédiée (environ 6 points)
- (a) B : propositions sur le poste seulement, jamais synchronisées
- (a) C : en équipe, l'assistant ne fait que répondre
- (b) A : copies jamais envoyées
- (b) B : copies envoyables, marquées « copie », avec un nouvel accord (genre project.copies)

Recommandation [P] : (a) A, (b) A

Bloque : T14 (a-A) ; T5 (b)

### D6

Forme de l'accord d'activation

- A : une case par assistant, aucune cochée, au moins une
- B : une seule case, à renouveler quand un assistant ou ses données s'ajoutent
- C : un accord unique qui vaut aussi pour les ajouts futurs (comportement actuel, jamais décidé)

Recommandation [P] : A ; B en repli. Ma lecture [P] de R-27 n'est pas un texte du propriétaire. Sous A ou B, un accord d'avant le 2026-09-28 devra être renouvelé pour envoyer une transcription.

Bloque : T3 (A ou B), T4 (A)

### D7

Qui peut interroger un assistant ?

- A : comme providers.run, écriture du groupe « providers »
- B : lecture pour les questions (tout compte qui lit le projet entier, Observateur compris), écriture pour les propositions
- C : A pour Administration, B pour Projet. Sous toutes les options, un invité ou un lecteur partiel ne peut pas interroger l'assistant Projet.

Recommandation [P] : A

Bloque : T8 ; d'ici là, la règle par défaut s'applique (refus sans permission explicite)

### D8

Où va la justification d'une proposition de l'assistant Projet ? (liée à D4)

- A : gardée avec la réponse, visible du seul auteur, et une mention fixe sur la proposition (suppose D4 = A ou C)
- A' : si D4 = B, montrée pendant la session puis perdue, avec la mention « justification non conservée »
- B : part avec la proposition (sourceExcerpt), visible de tous ses lecteurs et du point
- C : B seulement si tous les lecteurs lisent toutes les données envoyées, sinon A ou A'

Recommandation [P] : A avec D4-A ; A' si D4-B

Bloque : T9 (contenu de sourceExcerpt, et dépendance à T6 sous A), T14

### D9

Une permission de module (par exemple « Lire le registre des risques ») vaut-elle lecture des objets qu'il résume, pour l'assistant ? Votre texte R-21 dit : « Refus par défaut pour un accès non accordé ». Il ne tranche pas ce point.

- A : non ; chaque ligne d'un module est croisée avec la lecture de son type (état d'attente de T1)
- B : oui ; la permission du module suffit
- C : suivre la règle fixée pour les écrans (D-UC08-7 de la fiche uc08-visibilite, chantier fuites-preparation-divergences)

Recommandation [P] : A pour l'assistant, quelle que soit la règle des écrans : envoyer hors du poste est plus grave que montrer à l'écran

Bloque : Rien ; B ou C élargirait seulement le filtre de contexts/project.ts

Tranches qui ne dépendent d'aucune décision ouverte (d'après la fiche) :

- Moment A (coordination, AC-1 à AC-10, sans code)
- T0 — contrat commun des questions, genres de données, migration providers.0003_runs_scope, bouchons (2 points)
- T1 — moteur de l'assistant Projet, questions et point, serveur, avec la règle des lectures du §2.2.1 et la garde du message du fournisseur (5 points)
- T2 — moteur de l'assistant Administration, questions, serveur (2 points)

## 6. Constats du code actuel relevés par les relectures, sans chantier en cours

Prouvés par sonde à la tête (détail et preuves dans les fiches). Ceux qui ne dépendent d'aucune décision seront
confiés à des chantiers par la coordination ; les autres attendent les décisions ci-dessus.

### Relevés par la fiche `sync-documents`

- pc2, code de la tête c502f493. Une modification d'objet acceptée au point avant une clôture de projet faite sur un autre poste échoue durablement sur ce poste, et l'écart est caché au compte choisi.
  Parcours : A change le titre d'un objet et synchronise ; B, sans avoir tiré, clôture le projet, puis synchronise.
  Résultat [V] :
  - la clôture est acceptée au point, après la modification de A ;
  - sur B, la modification reçue échoue (sync_received outcome failed, FORBIDDEN « Ce projet est clôturé ou archivé ») ;
  - B garde « Préparer le comité », le point « Titre corrigé par A » ; differingTables = [items] ;
  - aucun conflit ; seul le message du cycle dit « 1 reçue(s) non appliquée(s) ici » ;
  - sync.journal().received.failed vaut 0 pour Lou (compte choisi) et 1 pour Camille.
  Causes :
  - core/items.ts:263 (et 195, 329, 384, 404) joue projects.assertWritable (core/projects.ts:186-190) même au rejeu reçu ;
  - le filtre par compte B-17 (sync/service.ts:3693-3697) cache l'échec, qui alimente l'avertissement « Écart avec le point ».
  Preuve : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-sync-documents-v8/sdv8-tete-projet-clos.test.ts (pc2) et tete-projet-clos.log dans le même dossier.
- pc1, code de la tête c502f493. Une écriture d'objet faite hors ligne sur un projet clôturé entre-temps au point reste appliquée sur son poste, présentée comme « droit retiré » avec « prendre acte » pour seul choix.
  Parcours : B change le titre d'un objet sans tirer ; A clôture le projet et synchronise ; B synchronise.
  Résultat [V] :
  - au point, items.update de B est refusé (FORBIDDEN « Ce projet est clôturé ou archivé ») ;
  - conflit {kind: right-removed, kindLabel « droit retiré pendant le travail hors ligne », choices [acknowledge]}, alors que Lou n'a perdu aucun droit ;
  - B garde « Titre de B », le point « Préparer le comité » ; differingTables = [items] ; divergence durable.
  Cause : authority.ts:927 range tout FORBIDDEN en right-removed, et aucun réalignement n'est offert.
  Preuve : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-sync-documents-v8/sdv8-tete-projet-clos.test.ts (pc1) et tete-projet-clos.log dans le même dossier.

### Relevés par la fiche `uc08-visibilite`

- **M1-d, ordre du jour.** `meetings.updateAgendaPoint` (réponse `AgendaPoint`) et `meetings.moveAgendaPoint` (réponse `AgendaPoint[]`) rendent à un compte qui écrit les réunions sans lire l'élément le titre réel d'un point repris (« Action SECRETE-AGENDA ») et son itemId. `items.get` de cet élément lui est refusé (FORBIDDEN). C'est vrai à c502f493 et avec le troisième tour des fuites, dont le `filterResult` n'a aucun cas pour elles. Preuves : sondes rv9 et C2, …/scratchpad/conception/v4/uc08-preuves-v10/v10-out-rv9-{head,t3}.txt et v10-out-ecritures-{head,t3}.txt ; code meetings/service.ts l. 639-687, catalog.ts l. 247-248.
- **M1-d, propositions de modification.** `meetings.get`, `updateNotes` et `setMeetingType` rendent à un lecteur de la seule réunion ce qu'une proposition de modification dit d'un élément illisible : `expected` (valeurs actuelles), `payload.title` (titre actuel quand il ne change pas), `targetItemId`, `baseRev` et `resultItemId`. Le champ `stale` passe de false à true quand l'élément change : le lecteur apprend quand l'élément est modifié. C'est vrai à la tête et avec le troisième tour. Preuves : sonde C2, v10-out-ecritures-{head,t3}.txt, lignes p5, p6 et « après changement de la cible » ; code core/proposals.ts l. 114-118.
- **M1-d, compte rendu.** `meetings.generateMinutes` relit l'état actuel de chaque élément créé ou modifié par une proposition acceptée, quels que soient les droits du compte. Elle reste permise tant que la réunion n'est pas annulée. Un rédacteur qui ne lit pas ces éléments reçoit donc leur titre et leurs faits clés actuels (« SECRETE-APRES », « SECRETE-CIBLE », « SECRETE-NOUVEAU »). Le brouillon refait est ensuite remis à tous les lecteurs et à tous les invités. Une décision du propriétaire est demandée (D-UC08-7, question 2). Preuves : C1 et C2 ; code meetings/service.ts l. 252-255 et 1137-1150, minutes.ts l. 88-97.
- **M1-f, historique.** L'historique d'une réunion lisible porte le texte d'éléments illisibles : titres des points repris dans `agenda_added`, `agenda_updated`, `agenda_moved` et `agenda_removed` ; référence et titre de l'élément créé dans `proposal_accepted`. Il est servi par `history.list({ entityId })` sur le poste détenteur, et par `GET /v1/history` (`sync.remoteHistory`) sur le poste du lecteur, où l'onglet « Historique » l'affiche. Aucun chantier en cours ne le traite (chantier fuites-historique proposé). Preuves : C2, H1 et P1 (uc08-preuves-v8 et v10) ; code access/service.ts l. 711-727 (`filterHistoryEvents` trie par entité seulement).
- **M1-f, documents.** Les événements `documents.divergence_applied` de l'historique d'un document lisible portent `data.from` : valeur de la fiche du projet (« Objectif SECRETE-FICHE ») et titre d'un élément illisible (« Action SECRETE-A1 »), pour un compte qui ne lit que ce document. Preuve : sonde H2, …/uc08-preuves-v8/v8-out-hist-tete.txt ; code documents/service.ts l. 2223-2229.
- **M1-g, invité sur le poste détenteur.** La permission dérivée « invité » ouvre `items.get` des éléments créés par la réunion à un invité dont la règle les masque : Cara (« @moi ») lit la décision et l'action créées, Bea (type action) lit la décision. Le point les retire pourtant de leur copie (décision 10A). Aucun chantier en cours ; fuites-invite-produits est proposé, avec un conflit à régler avec un essai du troisième tour. Preuves : C1 et P1 (v8-out-canaux-tete.txt, v8-out-poste-tete.txt, rejouées identiques) ; code reach.ts l. 135-146, meetings/guests.ts l. 25-43.
- **M1-e, copies partielles.** Sur un poste à copie partielle, un autre compte choisi, sans aucun rôle (Yan), lit par `projects.list` et `items.get` les copies du titulaire. Aucun chantier inscrit. Preuve : sonde W5, …/uc08-preuves-v8/v8-out-w5-tete.txt.
- **CS-1, synchronisation.** Sur un poste à copie partielle, chaque synchronisation d'un titulaire (par type ou « @moi ») déclenche `sync.scope_changed` puis un réalignement complet. Des refus `projects.get` sont aussi inscrits au Journal (S9-Tia, S10-Tia). Cause : `readableProjectsNow` (sync/service.ts l. 2291-2310) prend les copies pour des projets réels. Chantier à lancer après le dernier tour de sync-finance-portefeuille, non lancé. Preuves : S2b, S3b, S9, S10, B1 (…/conception/v3/uc08-preuves-v5 et v6).
- **E1, écriture sans lecture.** Un compte qui écrit les actions sans les lire (Wil) reçoit l'élément entier en réponse à `items.update` : titre « SECRETE-CIBLE », champ « SECRETE-NOUVEAU ». `items.get` du même élément lui est refusé. C'est vrai à la tête et avec le troisième tour. Le quatrième tour des fuites, en cours, ne le nomme que comme point ouvert pour la fiche du projet, sans le traiter. Ce constat est à qualifier par la coordination (C-11). Preuve : C2, lignes C2-WIL de v10-out-ecritures-{head,t3}.txt.

### Relevés par la fiche `connecteurs-familles`

- Référence inconnue écrite par un autre poste (a0d77cd4 et c502f493). Une ligne dont la référence est inconnue ici est créée par défaut, et aussi par politique (connectors.run rend applied: true, reasons: []). Sa référence est réécrite dans le fichier ; les références de deux lignes sont échangées en croix. L'autre poste relie alors la ligne réécrite, par son lien, à un autre de ses objets et le réécrit sans avertissement : l'objet répliqué de Bob devient {"ref":"A-2","title":"Ligne de Bob"} sur B seulement, avec l'historique created puis updated ; A garde un doublon (A-3 local, A-4 reçu). Code : spreadsheet.ts:389, 778-779, 796-798 ; liens rangés par clé, service.ts:1432-1433. Preuve : sonde u7.test.ts, rouge à la tête ; sorties dans …/sondes-connecteurs-familles-v7/tete-a0d77cd4/sorties-v7-tete.txt et sorties-v7-tete-5b755ca9.txt.
- Même défaut en mode individuel, entre deux espaces qui relient un fichier : l'espace 2 crée par défaut et réécrit les références ; l'espace 1 renomme ensuite « Objet de Camille » en « Ligne de Camille », par son lien, sans choix ni avertissement. Preuve : eu7.test.ts, rouge à la tête (mêmes fichiers de sortie).
- Deux espaces qui relient un même fichier pour des types différents (actions, préfixe A ; décisions, préfixe D) créent un objet de plus à chaque tour, par défaut : six objets en trois tours. Chaque ligne « disparue » reste ensuite signalée. Preuve : x7.test.ts, rouge à la tête et avec CF-E1a v6 (sorties-x7-unit7-tete-5b755ca9.txt). Dans un même espace, ce cas n'existe pas (service.ts:650-657, sonde X7-un-espace).
- Rapprochement par référence de l'objet d'un autre compte ou d'un autre espace, appliqué par défaut sans choix et même sous politique : P6, Q7 et E6 sont rouges à la tête. Cause : policy.ts:33-34 ne regarde que first. Messages faux hors première synchronisation : « Première synchronisation : … » (spreadsheet.ts:678) et la note de champ (l. 616-618).
- Références écrites en double par le connecteur. F7 : une création reçoit la référence d'une ligne dont la création a été refusée ; deux lignes A-2 sont écrites sans rien signaler. R5n7 sur le code actuel : 400 créations, la dernière ligne garde A-401, qui est donc écrite deux fois. S et D : « la première ligne l'emporte » (spreadsheet.ts:369-381) et réécrit l'objet. Aucun contrôle d'unicité après l'application.
- « Rien à synchroniser » alors qu'une ligne est signalée. Sous politique : policy.ts:67, et service.ts:1095 compte une ligne signal comme rien à faire. À l'écran de confirmation : « … Project OS et le fichier sont à jour. » (SyncPanel.tsx:159). Après une application par politique, le compte rendu ne cite pas ces lignes (ConnectionAccess.tsx:160-171). Preuve : l'essai unitaire Pol7 est rouge à la tête ; le reste est vu par lecture du code.
- Après un réalignement (sondes H1 et C, c502f493 ; le code des connecteurs est inchangé à a0d77cd4) : une ligne dont le lien est orphelin est rapprochée par sa référence de l'objet d'un autre compte, qui est réécrit sur ce poste seulement. Un compte limité ne peut plus analyser sa propre connexion (R4 : le projet n'est cherché que dans l'historique, projectOfEntity, access/service.ts:293).

### Relevés par la fiche `assistants-projet-admin`

- Fuite possible en lecture (même classe que le chantier fuites-preparation-divergences, hors de son périmètre écrit) : trois modules rendent des objets d'un type que le compte ne peut pas lister. Preuve, sonde zz-sonde-apa-v3 à 3c425fce. P7 : Basile a les groupes projects et risks, et items sur le seul type « action » ; items.list « risque » → FORBIDDEN, mais risks.register rend « risque:Risque confidentiel Z ». P8 (méthode builtin.phases) : items.list « livrable » → FORBIDDEN, mais phases.overview rend « Livrable secret L » dans checks[].failing. P9 : items.list « reunion » → FORBIDDEN, mais meetings.list rend « Réunion secrète R ». Code : risks/index.ts:19-23 lit session.items.list sans contrôle par type ; filterResult (access/service.ts:652-699) ne vise que quatre méthodes. Est-ce un défaut ? Cela dépend de la règle encore à décider (D9 de la fiche, D-UC08-7).
- Contenu envoyé visible d'un autre compte quand le fournisseur échoue : jusqu'à 300 caractères du message du serveur sont recopiés dans provider_runs.error et dans le résumé de l'historique (protocols.ts:192-209 httpError ; providers/service.ts:766-775 fail). Preuve, sonde P10 : un serveur répond 400 en recopiant le texte. Basile n'a pas « finance » (finance.budget → FORBIDDEN), et pourtant providers.runs et history.list lui rendent « Message du fournisseur : « Invalid request near: budget révisé de 12 345 euros est confidentiel. » ».
- Traces d'assistant non cloisonnées entre comptes d'un même poste : providers.runs n'a aucun filtre par compte (providers/service.ts:1027-1038, SELECT sur project_id et config_id seulement). Preuve : P10, Basile lit la trace du compte propriétaire (by « Testeur »). Sonde S1 de la v2, code inchangé depuis : la citation de l'envoi d'Alix est visible de Basile dans sourceExcerpt.
- Accord d'activation jamais relu et étendu en silence : il est enregistré comme union de libellés à l'activation (providers/service.ts:614-619) et prepare ne le relit pas (l. 646-694). Preuve : git show 15f716f6 (2026-09-28) ajoute « ou la transcription que vous choisissez » aux données de « Réunion — actions » ; les accords antérieurs, qui ne nomment pas cette donnée, continuent de servir l'envoi de transcriptions sans nouvel accord.

