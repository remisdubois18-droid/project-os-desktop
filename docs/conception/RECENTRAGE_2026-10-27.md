# Recentrage du produit — proposition à discuter (2026-10-27)

**Nature** : document de cadrage rédigé après l'arrêt de tous les chantiers demandé par le propriétaire (« on part trop loin encore »). Aucun code n'a été modifié pour l'écrire. Légende : **[confirmé]** réponse du propriétaire · **[vérifié]** relevé par une commande exécutée aujourd'hui · **[proposition]** à valider · **[hypothèse]** non vérifiée · **[ouvert]** à trancher ensemble.

## 1. Ce que le propriétaire a décidé aujourd'hui

1. **[confirmé]** Le premier vrai utilisateur est **une personne seule sur son PC**.
2. **[confirmé]** La collaboration entre PC (point de synchronisation, comptes d'équipe, invitations, clé de récupération, documents et modèles partagés entre postes) est **gelée** : on garde l'existant, on n'ajoute rien.
3. **[confirmé]** Windows vient **après** la redéfinition.
4. **[confirmé]** **La vision reste la même et ne se réduit pas** : l'application contient **tout ce dont un chef de projet a besoin**, ce qui lui fait **gagner un temps considérable**, dans **un seul espace** pour tout gérer. Le critère de priorité est donc : *« ce que cette fonction fait gagner à un chef de projet »* et *« tient-elle dans le même espace, sans outil à côté »*. Fonctions citées explicitement : un Kanban intégré style Trello, la visionneuse PowerPoint, l'automatisation des comptes rendus, la transcription des audios, un espace de création de modèles (contrôle des champs, reprise des données d'un document à un autre), un espace de création de méthode ; **le tout simple et compréhensible**.
5. **[confirmé]** Méthode de travail : ORCH reste autonome sur les chantiers, mais **ils sont d'abord redéfinis ensemble dans leur globalité** ; aucun chantier n'est lancé avant cet accord. Les 7 sessions en cours ont été interrompues ; la boucle de reprise est désarmée.

## 2. Ce que la vision d'origine disait déjà

`docs/PRODUCT_VISION.md` : un seul logiciel desktop ; **« local d'abord : aucune connexion obligatoire pour les parcours essentiels »** ; « la collaboration avec serveur partagé est une évolution **à préparer architecturalement** ; le premier usage doit rester autonome ». UC-42 : « le mode collaboratif n'est **pas requis en première version** ». Les cinq parcours de recette indispensables sont : sans IA, méthode personnalisée, réunion assistée, résilience (sauvegarde → restauration), extension.

## 3. Ce que le dépôt contient réellement **[vérifié]**

| Mesure | Valeur |
|---|---|
| Cas d'usage (STATUS.md) | **36 « vérifié (Linux) »**, 5 « intégré » (UC-26, 31, 36, 40, 41), 1 « en développement » (UC-42) |
| Code applicatif (`src`, TypeScript) | 171 377 lignes ; essais et aides de test 183 889 lignes |
| Fiches de chantier / décisions | 193 fiches ; 58 décisions (D-01 à D-58) |
| Plus gros modules backend | `sync` 10 737 · `documents` 8 065 · `backup` 6 688 · `access` 5 717 · `connectors` 5 013 · `extensions` 4 317 · `core` 4 144 · `recordings` 3 496 · `providers` 3 152 · `imports` 2 639 · `meetings` 2 052 · `portfolio` 1 080 |
| Collaboration (backend `sync`, `access`, `hosting`, `sync-server` ; écrans `sync`, `access`, `team-setup`, `hosting` ; noyau `sync`, `access`) | ≈ 31 000 lignes, soit ≈ 18 % du code applicatif **[hypothèse]** : la part de `access` utile à une personne seule n'a pas été isolée |
| Historique d'intégration | sur 807 commits, 228 citent la collaboration ou la sécurité d'équipe, 92 citent projets, Studio, méthodes ou réunions (décompte grossier par mots-clés) |

**Lecture** : le cœur pour une personne seule (UC-01 à UC-35 et UC-37) est, selon STATUS.md, **déjà presque entièrement construit et vérifié sous Linux**. L'effort des dernières semaines est allé à ce qui n'était pas requis en première version (collaboration, comptes d'équipe, assistants, Windows hébergé, OneNote Windows, sécurité des rejeux entre postes). Le produit a manqué d'un **critère d'arrêt** et d'un **retour d'une vraie personne** ; l'inventaire en cours dira quelles fonctions voulues par le propriétaire manquent encore (Kanban style Trello, visionneuse PowerPoint, etc.).

## 4. Proposition de découpage — ce qui est dans le produit **[proposition, corrigée après la précision du propriétaire]**

Le produit reste **tout-en-un**. Le découpage ne sert pas à retirer des fonctions : il sert à dire dans quel ordre on les juge, et à ne plus laisser une couche technique passer avant ce qui fait gagner du temps.

**A. Le travail quotidien du chef de projet** : espace local, méthodes et Studio, projets, actions en plusieurs vues (dont le Kanban), cockpit, risques, budget, changements, jalons, portefeuille, clôture, historique, sauvegarde et restauration (UC-01 à UC-22, UC-37).

**B. Les gains de temps** : modèles de documents et génération, reprise des données d'un document à l'autre, visionneuse de documents, réunions (préparation, notes, enregistrement), **transcription audio, compte rendu automatique, propositions d'actions et de décisions**, import de projets existants, assistants IA (UC-23 à UC-35, UC-06, UC-31, UC-41). **Ce sont des fonctions du produit, pas des options de second rang** : leur état réel est l'objet de l'inventaire en cours.

**C. Les ouvertures techniques**, jamais requises pour A et B : extensions, connecteurs, fournisseurs, lecteurs de formats facultatifs (UC-38 à UC-40).

**D. La collaboration entre PC — gelée** par décision du propriétaire : UC-42 et le volet équipe de UC-36 ; code et essais conservés, aucune fonction nouvelle. L'entrée reste le bouton « Passer en espace d'équipe » ; une personne seule ne la rencontre pas **[à vérifier à l'écran]**.

## 5. Architecture : ce qu'il faut vérifier, pas reconstruire **[proposition]**

1. **La couche C est-elle retirable ?** Vérifier par `lint:boundaries` (ou son extension) que le cœur n'importe jamais `sync`, `sync-server`, `hosting` ni la partie équipe d'`access` **[ouvert : non vérifié]**. Si oui, l'architecture est déjà la bonne et le gel ne coûte rien ; sinon, c'est le seul chantier d'architecture à faire.
2. **La couche B est-elle optionnelle à l'exécution ?** Parcours « sans IA » et « extension » de la recette : désactiver ou retirer une ouverture ne doit rien casser **[déjà prouvé en partie par UC-38, UC-41 ; à rejouer]**.
3. **Retirée le 2026-10-27 (c'était ma proposition, pas une décision du propriétaire)** : la règle « aucun changement de modèle de données ni de contrat pendant le recentrage » est supprimée ; un changement est possible quand la fonction voulue l'exige (ordre des cartes, étiquettes, commentaires, pièces jointes, copie de projet), **validé avant lancement**. Pas de changement de stack sans accord.

## 6. Ce qui manque pour que le produit soit **utile** **[proposition]**

Des preuves d'abord, puis les fonctions manquantes que l'inventaire en cours établira (Kanban style Trello, visionneuse PowerPoint, compte rendu automatique, transcription, modèles avec contrôle des champs, création de méthode simple).
1. **Un parcours réel de bout en bout, joué comme un débutant** sur l'application assemblée : installer → espace → méthode → projet → tâches en plusieurs vues → document → réunion manuelle → clôture → sauvegarde et restauration. Avec captures relues. (Recette « sans IA » + « résilience ».)
2. **La simplicité du premier lancement** : temps et nombre de clics jusqu'au premier projet ; textes sans jargon.
3. **Un vrai projet**, le vôtre, choisi par vous, passé dans l'outil pour voir ce qui gêne **[ouvert : lequel ?]**.
4. **Windows 11** — plus tard, comme décidé.
5. **Un état écrit une seule fois** : STATUS.md reste la seule vérité ; les 193 fiches sont rangées en archive, sans les supprimer.

## 7. Sort des chantiers interrompus **[proposition, à valider un par un]**

| Chantier | État au moment de l'arrêt | Proposition |
|---|---|---|
| UC36-C4 (reverrouillage à chaque lancement) | lecture du code, rien d'écrit | **geler** (collaboration) |
| DOC-4 (deux instances réelles pour les documents) | non lancé | **geler** (collaboration) |
| SEC-REPLAY-IDENTIFIANTS | la session annonçait « écriture hors espace de B prouvée » pour un identifiant de document forgé ; rien de corrigé ni fusionné | **[ouvert]** voir §8 |
| V14a, V14b1, V14b2, V14q1, V14q2 (vérification complète de la tête) | démarrées, aucun rapport | **relancer une seule fois** quand le périmètre est validé : c'est la preuve la plus utile |
| OneNote Windows (W3c à W3e), W0/W1 Windows | non lancés | **plus tard** |
| Assistants IA, transcription, compte rendu automatique | intégrés ; transcription et fournisseurs prouvés avec un serveur simulé, jamais avec un vrai fournisseur ni un vrai audio | **à juger après l'inventaire** : ce sont des gains de temps voulus par le propriétaire, pas des fonctions à geler |
| UC-26 « ouvrir avec un éditeur » | « intégré », pas « vérifié » | **candidat à clore** (cœur) |
| Reliquat DOC-1b (arrêt brutal), unification des aides e2e, rangement de `doc-versions-montage.ts` | notés | **geler** avec la collaboration |

## 8. Point de sécurité à trancher **[ouvert]**

Une opération de rejeu forgée par un membre d'équipe pourrait, d'après la session interrompue, faire écrire un fichier **hors du dossier prévu** sur un poste récepteur. Elle n'est atteignable **qu'en mode équipe avec un point de synchronisation**. Options : (a) corriger quand même, petit chantier de validation d'identifiants, parce que le code reste livré ; (b) documenter comme limite connue tant que le mode équipe n'est pas proposé. Recommandation d'ORCH : **(a)**, mais seulement après l'accord sur ce recentrage.

## 9. Ce que je ne fais pas tant que ce document n'est pas validé

Lancer un chantier ; fusionner une branche ; modifier `docs/STATUS.md` ; armer une boucle automatique.
