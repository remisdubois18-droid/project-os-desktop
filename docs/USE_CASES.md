# Catalogue des cas d'usage — cible UC-01 à UC-42

Statut : **cadrage produit**, aucun cas n'est réputé implémenté. Les ajouts « Besoin confirmé » datés renvoient aux décisions du propriétaire (`docs/coordination/REGISTRE_DECISIONS.md`) ; la mention « Implémentation future » distingue ce qui reste à construire de ce qui existe (état : `docs/STATUS.md`). Les critères ci-dessous décrivent le comportement à vérifier ; chaque tranche doit ensuite préciser erreurs, permissions, migrations et tests. Les priorités et dates de livraison restent à arbitrer dans le plan de réalisation.

## A. Démarrage et espaces de travail

| ID | Acteur et besoin | Critère de vérification principal |
|---|---|---|
| UC-01 | Utilisateur : installer et lancer le logiciel sur un PC. | Une installation neuve permet un premier lancement sans serveur, cloud, abonnement ni IA obligatoires. |
| UC-02 | Utilisateur : créer un espace de travail local. | L'espace créé est rouvert après fermeture de l'application avec ses paramètres et données. **Besoin confirmé (2026-09-27, R-03)** : un même espace est utilisé par les membres d'une équipe depuis plusieurs ordinateurs, avec travail hors ligne ; hébergement du partage au choix (local de l'équipe ou cloud), aucun obligatoire ; un espace individuel reste sans serveur. *Implémentation future* : `docs/conception/COLLABORATION.md` (le verrou actuel, un poste à la fois, ne répond pas à la cible). |
| UC-03 | Utilisateur : sauvegarder, exporter, déplacer, importer et restaurer l'espace. | Une restauration sur une installation propre restitue les données liées ; une archive invalide est refusée sans altérer l'espace courant. **Besoin confirmé (2026-09-27, R-14)** : restauration possible comme copie (nouvel identifiant d'espace) ; aucune purge automatique des sauvegardes sans choix explicite. *Implémentation future* : restauration comme copie (EC-35) ; l'absence de purge est l'état actuel. *Mise à jour du 2026-09-27 (soir)* : restauration comme copie réalisée et vérifiée sous Linux (EC-35 fermé ; recette Windows à faire). |
| UC-04 | Utilisateur : choisir une méthode fournie ou vierge. | Le choix est explicite, la méthode et sa version sont associées au projet, et une méthode vierge reste utilisable. |
| UC-05 | Débutant ou expert : créer un projet avec aide adaptée. | Le parcours guidé demande le minimum utile ; l'expert peut accéder aux paramètres avancés sans perdre les saisies. |
| UC-06 | Chef de projet : importer un projet déjà commencé. | Les données et documents importés sont prévisualisés, rapprochés et conservés avec leur provenance ; les erreurs sont signalées. |

## B. Studio de conception

| ID | Acteur et besoin | Critère de vérification principal |
|---|---|---|
| UC-07 | Administrateur de méthode : définir objets, champs et relations. | Un nouvel objet et ses champs deviennent utilisables sans modification du code ; les contraintes et relations sont contrôlées. |
| UC-08 | Administrateur : composer formulaires, écrans, vues et tableaux de bord. | Une vue publiée utilise les objets configurés et respecte visibilité, lecture et modification autorisées. |
| UC-09 | Administrateur : composer phases, activités, livrables, jalons et rôles. | Une méthode créée dans le Studio pilote un projet réel sans phase codée en dur. **Besoin confirmé (2026-09-27, R-11)** : dates des jalons facultatives et modifiables par projet ; un workflow prédéfini peut suggérer une date, que l'utilisateur garde libre de changer ; modifications tracées. *Implémentation future* : suggestion de date (EC-38) ; date facultative et traçabilité existent. |
| UC-10 | Administrateur : définir états et transitions du workflow. | Une transition autorisée fonctionne ; une transition interdite ou dont les conditions échouent explique le blocage. **Besoin confirmé (2026-09-27, R-06)** : choix possible de modèles de workflow prédéfinis, puis configuration libre. *Implémentation future* : bibliothèque de modèles (EC-37). |
| UC-11 | Administrateur : définir règles, calculs, contrôles et dérogations. | Les mêmes données produisent un résultat reproductible ; une dérogation justifiée reste traçable. |
| UC-12 | Administrateur : simuler une méthode avant publication. | Le simulateur détecte au moins les étapes inaccessibles, prérequis impossibles et cycles non souhaités. |
| UC-13 | Administrateur : publier, versionner, partager et importer une méthode. | Le pack conserve définitions, dépendances et version ; une importation ne remplace pas silencieusement une version existante. **Besoin confirmé (2026-09-27, R-15)** : les utilisateurs créent, versionnent et partagent des packs de workflows, formulaires et modèles, sans appartenance obligatoire ; installation et évolution sans effacer ni imposer des éléments personnalisés. *Implémentation future* : packs à grain fin (EC-39). |
| UC-14 | Chef de projet : examiner une migration de méthode. | Le projet conserve sa version tant que la migration n'est pas acceptée ; impacts et éventuel retour arrière sont présentés. |

## C. Pilotage de projet

| ID | Acteur et besoin | Critère de vérification principal |
|---|---|---|
| UC-15 | Chef de projet : consulter un cockpit. | Avancement, blocages, prochaine action, décision attendue et prochain jalon proviennent des données réelles du projet. |
| UC-16 | Équipe : suivre actions et tâches dans plusieurs vues. | Une action modifiée en liste apparaît modifiée en Kanban, planning et calendrier, avec le même identifiant. |
| UC-17 | Chef de projet : suivre les risques. | Cotation, traitement et statut sont configurables ; registre et matrice affichent les mêmes risques. **Besoin confirmé (2026-09-27, R-06)** : aucun seuil de risque imposé ; configuration libre. |
| UC-18 | Chef de projet : suivre budget, achats, ressources et charge. | Les calculs et champs appliqués sont visibles et cohérents ; une organisation peut étendre son modèle. **Besoin confirmé (2026-09-27, R-06, R-12)** : aucun seuil de budget ou de charge imposé ; capacité par projet et partagée, avec indication claire de celle utilisée. *Implémentation future* : indication de la capacité appliquée (EC-36). *Mise à jour du 2026-09-27 (soir)* : indication réalisée et vérifiée sous Linux (EC-36 fermé ; recette Windows à faire). |
| UC-19 | Décideur : instruire un changement majeur. | Demande, impacts, arbitrage et nouvelle référence approuvée sont conservés sans écraser l'état initial. |
| UC-20 | Décideur : valider un jalon. | Les prérequis sont contrôlés ; réserve, refus ou dérogation sont enregistrés avec leur auteur et leur motif. |
| UC-21 | Responsable : suivre le portefeuille. | Les indicateurs peuvent remonter aux projets sources ; dépendances et charge partagée sont visibles. **Besoin confirmé (2026-09-27, R-12)** : la charge partagée dit clairement quelle capacité est utilisée. *Implémentation future* : EC-36. *Mise à jour du 2026-09-27 (soir)* : réalisé et vérifié sous Linux (EC-36 fermé ; recette Windows à faire). |
| UC-22 | Chef de projet : clôturer et archiver. | Les contrôles de clôture s'exécutent ; bilan et historique restent consultables selon les droits. |

## D. Documents

| ID | Acteur et besoin | Critère de vérification principal |
|---|---|---|
| UC-23 | Administrateur : créer ou importer des modèles documentaires. | Un modèle est prévisualisable, versionné et rattachable à une méthode sans format propriétaire du noyau imposé aux données. **Ajout du 2026-09-27 (décision R-16)** : un modèle générique peut exister sans rattachement à une méthode, un pack, une organisation ou un projet ; il peut être anonymisé : champs neutres, aucune identité ni métadonnée identifiante (le retrait par défaut des propriétés identifiantes d'un fichier importé est un choix technique provisoire) ; **précision du 2026-09-27 (contrôle R-16)** : retirer les métadonnées identifiantes d'une copie ne rend pas le modèle anonyme, car le contenu visible (texte, noms, logos, images) est copié tel quel ; l'application le dit et invite à relire ce contenu avant tout partage ou ajout à la bibliothèque générique ; les modèles fournis avec l'application sont neutres ; l'utilisateur peut le créer, l'importer, le prévisualiser, le copier, le conserver, l'archiver, le restaurer et le réutiliser, puis l'associer ou le personnaliser volontairement ; aucun modèle utilisateur n'est retiré automatiquement quand un catalogue évolue : un modèle obsolète ou remplacé est signalé, restaurable et personnalisable. **Besoin confirmé (2026-09-27, R-02)** : modèles et documents de **tous les formats des suites Microsoft et LibreOffice**, pas seulement DOCX ; opérations attendues : importer, prévisualiser, générer, exporter ; l'édition directe dans Project OS n'est pas demandée ; matrice format × opération × fidélité, aucun format déclaré couvert sans test. *Implémentation future* : `docs/conception/FORMATS.md` (DOCX seul aujourd'hui pour les modèles). |
| UC-24 | Administrateur : lier un modèle aux champs configurés. | Un champ supprimé ou renommé est détecté avant publication ; les correspondances restent explicites. **Ajout du 2026-09-27 (décision R-16)** : l'association d'un modèle générique à une méthode, un type ou un projet est volontaire et réversible ; l'évolution d'un catalogue (nouvelle version, dépréciation, remplacement) ne supprime ni ne convertit silencieusement un modèle ou une correspondance : elle la signale, avec restauration ou personnalisation possible. |
| UC-25 | Chef de projet : générer un document prérempli. | Les valeurs proviennent des données de référence configurées ; une valeur absente est signalée sans être inventée. **Besoin confirmé (2026-09-27, R-02)** : génération dans chaque format de la matrice. *Implémentation future* : `docs/conception/FORMATS.md`. |
| UC-26 | Utilisateur : ouvrir le document avec un éditeur disponible. | L'éditeur choisi ouvre le bon fichier ; le retour dans le projet préserve la version et signale les modifications. **Besoin confirmé (2026-09-27, R-02)** : la modification d'un fichier reste faite dans l'éditeur du poste (pas d'édition intégrée demandée) ; prévisualisation dans Project OS pour chaque format de la matrice. *Implémentation future* : prévisualisation fidèle. |
| UC-27 | Utilisateur : gérer statut, version, recherche et archivage. | Une version validée demeure consultable ; la nouvelle version ne remplace pas silencieusement l'ancienne. **Besoin confirmé (2026-09-27, R-07)** : aucun cycle documentaire imposé (un cycle n'existe que si la méthode en déclare un). |
| UC-28 | Utilisateur : détecter une divergence documentaire. | L'écart entre document et donnée de référence est présenté avec provenance ; aucune correction métier silencieuse. |

## E. Réunions, comptes rendus et décisions

| ID | Acteur et besoin | Critère de vérification principal |
|---|---|---|
| UC-29 | Organisateur : planifier et préparer une réunion projet. | Ordre du jour et dossier reprennent des éléments réels du projet et restent modifiables avant réunion. **Besoin confirmé (2026-09-27, R-13)** : types de réunion génériques et personnalisables. |
| UC-30 | Participant : tenir une réunion dans l'application. | Notes, participants et pièces jointes restent liés à la réunion ; l'enregistrement est facultatif et visible. **Besoin confirmé (2026-09-27, R-04)** : audio engagé ; enregistrement facultatif, visible, avec consentement. *Implémentation future* : `docs/conception/FOURNISSEURS.md` ; moteur, consentement et conservation à préciser (R-23). |
| UC-31 | Organisateur : transcrire selon les règles autorisées. | Fournisseur, consentements/informations requis et conservation appliquée sont visibles ; le parcours sans transcription fonctionne. **Besoin confirmé (2026-09-27, R-04)** : transcription engagée, fournisseur non figé (local ou externe au choix, à préciser : R-23). *Implémentation future*. |
| UC-32 | Rédacteur : obtenir un compte rendu adapté au type de réunion. | Le compte rendu distingue faits, propositions et points incertains et peut être corrigé avant publication. |
| UC-33 | Chef de projet : examiner les actions et décisions proposées. | Accepter, modifier ou rejeter chaque proposition ; rien n'entre dans les registres officiels avant validation humaine. |
| UC-34 | Chef de projet : vérifier source, doublons et contradictions. | Une proposition peut renvoyer à la note ou transcription source ; doublons et contradictions sont signalés comme alertes à arbitrer. |
| UC-35 | Chef de projet : intégrer les éléments validés au projet. | Une action validée apparaît sous le même identifiant dans le registre, le cockpit, le planning et la prochaine réunion. |

## F. Administration, IA et extensibilité

| ID | Acteur et besoin | Critère de vérification principal |
|---|---|---|
| UC-36 | Administrateur : gérer comptes, rôles et droits. | Un utilisateur n'accède qu'aux opérations autorisées ; le mode local individuel n'exige pas un annuaire. **Besoin confirmé (2026-09-27, R-01, R-03)** : comptes et rôles ; droits d'équipe dans la version diffusée ; conçus sans serveur imposé ; matrice exacte à préciser (R-21) ; le mode individuel reste sans annuaire. *Implémentation future* : `docs/conception/COLLABORATION.md`. |
| UC-37 | Responsable : consulter l'historique. | Auteur, date, ancienne et nouvelle valeur des changements sensibles sont traçables et non modifiables par un utilisateur ordinaire. |
| UC-38 | Utilisateur : installer et gérer une extension. | L'extension annonce version, capacités, permissions et compatibilité ; son absence n'empêche pas le noyau de fonctionner. **Besoin confirmé (2026-09-27, R-17, R-15)** : la cible autorise des extensions qui exécutent du code, avec exécution isolée et permissions demandées explicitement ; aucun accès silencieux aux fichiers, au réseau ou aux données. *Implémentation future* : `docs/conception/EXTENSIONS_CODE.md` (aujourd'hui : extensions déclaratives seulement). |
| UC-39 | Expert : connecter un outil externe. | Correspondances et système maître sont explicites ; conflit, erreur de synchronisation et reprise sont visibles. **Besoin confirmé (2026-09-27, R-18)** : connecteurs par fichiers **et** connexions à des outils ; architecture extensible ; outils prioritaires à préciser (R-26). *Implémentation future* : `docs/conception/FOURNISSEURS.md` (aujourd'hui : fichiers CSV, XLSX, ICS). |
| UC-40 | Administrateur : choisir des fournisseurs de stockage, documents, transcription et IA. | Un fournisseur peut être remplacé via contrat stable ; aucun fournisseur commercial n'est requis par le cœur. **Besoin confirmé (2026-09-27, R-04, R-18, R-19)** : fournisseurs choisis par l'utilisateur, jamais figés. *Implémentation future* : `docs/conception/FOURNISSEURS.md`. |
| UC-41 | Utilisateur : solliciter les assistants Projet, Réunion ou Administration. | Réponse contextualisée et sourcée lorsque possible ; l'IA désactivée ne bloque pas les fonctions essentielles. **Besoin confirmé (2026-09-27, R-19)** : application complète sans IA obligatoire ; assistants facultatifs, prêts à brancher, fournisseur choisi par l'utilisateur. *Implémentation future*. |
| UC-42 | Organisation : passer plus tard à la collaboration. | Les contrats et migrations n'imposent pas de réécrire le modèle métier local ; le mode collaboratif n'est pas requis en première version. **Révision du 2026-09-27 (décisions R-01, R-03)** : la phrase « le mode collaboratif n'est pas requis en première version » est **remplacée** : la version diffusée comprend le travail d'équipe (même espace depuis plusieurs ordinateurs, comptes, rôles, synchronisation, hors ligne, conflits), avec hébergement au choix (local de l'équipe ou cloud), aucun obligatoire ; les contrats et migrations continuent de ne pas imposer de réécrire le modèle métier local. *Implémentation future* : `docs/conception/COLLABORATION.md`. |

## Parcours transversaux indispensables à la recette

1. **Sans IA** : installer → créer espace → choisir méthode → créer projet → tâche → vues → document → réunion manuelle → clôture.
2. **Méthode personnalisée** : créer objet/champ/formulaire/workflow → simuler → publier → créer projet → faire évoluer la méthode sans changement silencieux du projet.
3. **Réunion assistée** : préparer → enregistrer ou noter → transcrire facultativement → proposer éléments → valider humainement → retrouver une même action dans toutes les vues.
4. **Résilience** : sauvegarder → fermer → restaurer sur installation propre → vérifier données, versions, relations et historique.
5. **Extension** : installer un fournisseur → activer une capacité → échanger les données selon un maître explicite → désactiver le fournisseur sans perdre les données de base.

