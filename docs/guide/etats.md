# Annexe — états des cas d’usage repris par le guide

Source : `docs/STATUS.md`, copie du 2026-12-17 (colonne « État », recopiée sans la modifier). La colonne « Chapitre » dit
où le guide décrit le cas d’usage. Le guide n’invente aucun état : quand `docs/STATUS.md` change, cette copie doit changer
avec lui, et la commande `node docs/guide/verifier-guide.mjs` échoue tant que les deux tableaux diffèrent.

Lire « vérifié (Linux) » comme : parcours de bout en bout réussi dans l’application assemblée sous Linux, avec données
réelles sur disque et relance de l’application. Ce n’est ni une validation par une personne ni une preuve sous Windows.

« Windows non vérifié » vaut pour toutes les lignes : la recette Windows de décembre 2026 a été jugée bonne par le propriétaire
(14/12/2026), mais sans relevé cas d’usage par cas d’usage.

Les cas d’usage UC-36 (comptes, rôles, droits) et UC-42 (collaboration à plusieurs postes) sont **retirés de la V1**
(décisions D-312 et D-313) : le chapitre qui les décrivait est rangé dans [archive/](archive/README.md). L’échange d’un
projet par fichier entre deux postes reste décrit au [chapitre 16](16-partage-de-projet.md).

| UC | Intitulé | État dans `STATUS.md` | Chapitre |
|---|---|---|---|
| UC-01 | Installer et lancer | vérifié (Linux) | [1](01-installer-demarrer.md) |
| UC-02 | Espace local | vérifié (Linux) ; ouverture malgré un fichier conservé abîmé (D-372) | [2](02-espace-sauvegarde.md) |
| UC-03 | Sauvegarde, export, restauration | vérifié (Linux) ; copie proposée à la création d’un espace, rappel « jamais sauvegardé » sans programmation (D-371) ; mots de passe des copies, exports et coffre à 12 caractères, mots courants refusés, copies programmées suivant le changement du mot de passe de l’espace (D-466) | [2](02-espace-sauvegarde.md) |
| UC-04 | Choisir une méthode | vérifié (Linux) ; méthodes prêtes à l’emploi proposées dans « Nouveau projet » (D-356) ; une phrase par méthode, sans numéro de version, Méthode simple conseillée en tête, détail replié (audit du 18/12, C5) | [1](01-installer-demarrer.md) |
| UC-05 | Créer un projet guidé/expert | vérifié (Linux) | [1](01-installer-demarrer.md), [4](04-projets-vues.md) |
| UC-06 | Importer un projet | vérifié (Linux) pour CSV et XLSX ; `.vcf`, `.mpx`, XML de projet, Access `.mdb`/`.accdb` et ODB (Linux Debian 13 seulement) intégrés ; `.mpp` binaire non pris en charge, dit clairement (pièce et assistant d’import, vérifié Linux) | [10](10-import.md) |
| UC-07 | Objets, champs, relations | vérifié (Linux) | [3](03-methodes-studio.md) |
| UC-08 | Formulaires, vues, tableaux de bord | vérifié (Linux), hors visibilité réglée par vue ou par champ | [3](03-methodes-studio.md) |
| UC-09 | Phases, livrables, jalons, rôles | vérifié (Linux), rôles de projet compris | [5](05-phases-jalons.md) |
| UC-10 | États et transitions | vérifié (Linux), condition « objets liés » comprise | [3](03-methodes-studio.md) |
| UC-11 | Règles, calculs, dérogations | vérifié (Linux) | [3](03-methodes-studio.md) |
| UC-12 | Simuler une méthode | vérifié (Linux) ; rubriques des modèles de documents fournis que la méthode ne remplit pas, montrées au Studio (D-356) | [3](03-methodes-studio.md) |
| UC-13 | Publier, versionner, importer | vérifié (Linux) | [3](03-methodes-studio.md) |
| UC-14 | Migration de méthode | vérifié (Linux) | [3](03-methodes-studio.md) |
| UC-15 | Cockpit | vérifié (Linux) | [4](04-projets-vues.md) |
| UC-16 | Actions multi-vues | vérifié (Linux) | [4](04-projets-vues.md) |
| UC-17 | Risques, RAID (hypothèses, dépendances) | vérifié (Linux), sur les méthodes fournies simple et par phases (D-352) ; page ouverte sur la liste courte des risques, matrice et cotation repliées, sans section Actions ni second bouton de création (chantier D3 de l’audit du 18/12/2026) | [6](06-risques-budget.md) |
| UC-18 | Budget, achats, ressources | vérifié (Linux) ; marchés et achats dans la Méthode par phases fournie (D-352), budget sur méthode configurée ; case « Budget du projet » et phrase du reste sur la page Budget, éléments ouverts d’une personne tous projets depuis la Liste des personnes (audit du 18/12/2026, U5) | [6](06-risques-budget.md) |
| UC-19 | Changement majeur | vérifié (Linux), coût dans les références compris | [5](05-phases-jalons.md) |
| UC-20 | Valider un jalon | vérifié (Linux) ; éléments restés ouverts d’une étape passée comptés et reportables (D-366) | [5](05-phases-jalons.md) |
| UC-21 | Portefeuille | vérifié (Linux) | [7](07-portefeuille.md) |
| UC-22 | Clôturer et archiver | vérifié (Linux), archivage du projet compris | [5](05-phases-jalons.md) |
| UC-23 | Modèles documentaires | vérifié (Linux) pour DOCX, ODT, bibliothèque générique et contenu actif ; autres formats partiels selon `docs/formats/MATRICE.md` ; Word non vérifié | [8](08-documents-modeles.md) |
| UC-24 | Lier modèle et champs | vérifié (Linux) | [8](08-documents-modeles.md) |
| UC-25 | Générer un document | vérifié (Linux) ; un document par ligne d'une liste XLSX, ODS ou CSV en une action (D-345) | [8](08-documents-modeles.md), [15](15-communications.md) |
| UC-26 | Ouvrir avec un éditeur | vérifié (Linux) avec ouverture système simulée | [8](08-documents-modeles.md) |
| UC-27 | Statut, version, recherche | vérifié (Linux) | [8](08-documents-modeles.md) |
| UC-28 | Divergence documentaire | vérifié (Linux) pour DOCX, ODT, XLSX et ODS ; présentations : limite dite à l’écran (non prises en charge) | [8](08-documents-modeles.md) |
| UC-29 | Préparer une réunion | vérifié (Linux) ; invitation par Outlook ou par la messagerie du projet (D-353) | [9](09-reunions-enregistrements.md) |
| UC-30 | Tenir une réunion | vérifié (Linux) sans audio ; enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) | [9](09-reunions-enregistrements.md) |
| UC-31 | Transcrire | moteur externe vérifié (Linux, serveur simulé) ; moteur local : parcours vérifié (Linux) avec travailleur factice ; moteur réel sans essai reproductible ; transcription d'un tiers importée en `.vtt`, `.srt`, `.txt` ou Word Teams `.docx` (D-355, jamais essayé sur un vrai fichier Teams) | [9](09-reunions-enregistrements.md) |
| UC-32 | Compte rendu par type | vérifié (Linux), manuel | [9](09-reunions-enregistrements.md), [15](15-communications.md) |
| UC-33 | Examiner les propositions | vérifié (Linux) | [9](09-reunions-enregistrements.md) |
| UC-34 | Source, doublons, contradictions | vérifié (Linux) | [9](09-reunions-enregistrements.md) |
| UC-35 | Intégrer les éléments validés | vérifié (Linux) | [9](09-reunions-enregistrements.md) |
| UC-36 | Comptes, rôles, droits | retiré de la V1 (D-312, D-313) | aucun (retiré de la V1) |
| UC-37 | Historique | vérifié (Linux) | [14](14-historique.md) |
| UC-38 | Extensions | vérifié (Linux), code isolé compris (bac à sable réel, compte non root) ; « éditeur vérifié » réservé aux clés approuvées, empreinte approuvée à l’installation (D-378) | [11](11-extensions.md) |
| UC-39 | Connecteurs | vérifié (Linux) ; Microsoft 365 contre un Microsoft simulé : connexion sans copier d’adresse, réunion Teams, dépôt et reprise OneDrive/SharePoint, tâches Planner reprises comme actions (D-358) — jamais essayé sur un vrai compte | [12](12-connecteurs-assistants.md) |
| UC-40 | Fournisseurs | vérifié (Linux) sur serveur simulé | [12](12-connecteurs-assistants.md) |
| UC-41 | Assistants IA | vérifié (Linux) sur serveur simulé ; Claude branché (D-318), changements proposés validés un par un (D-324) ; masquage mesuré, rappel 100 % sur 387 cas (77,3 % avant), aperçu exigé avant tout envoi (D-344, `docs/qualite/MESURE_ANONYMISATION.md`) ; vérification complète sur le vrai service, à lancer avec sa clé (D-346) ; compte Claude par Claude Code du poste, compte ChatGPT ou IA du poste au choix, essayés sur service simulé et faux Claude Code (D-430) ; identifiants masqués, mots à majuscule restés en clair surlignés, dix essais d’injection, avis « élément venu de l’extérieur » au remplissage (D-378, `docs/qualite/INJECTIONS_ASSISTANT.md`) | [12](12-connecteurs-assistants.md) |
| UC-42 | Collaboration à plusieurs postes | retiré de la V1 (D-312, D-313) | [16](16-partage-de-projet.md) |
