# Consigne de chantier — Installation, sauvegarde et exploitation

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `installation` · vague 2
- Branche : `claude/audit2112-installation`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Touche la conservation et l'effacement des copies de sécurité : risque pour les données.
- But : Que les copies automatiques ne s'accumulent plus sans fin, que la sauvegarde programmée rattrape un passage manqué, et que la DSI dispose d'un guide de déploiement.

## Ordre de travail

1) RCD-09 et FSE-11. 2) FSE-02 (rattrapage, âge de la copie). 3) FSE-07. 4) Guide DSI (FSE-06). 5) Propositions.

## Fichiers

Attribués à ce chantier :

- src/backend/modules/backup/index.ts : copies automatiques d'avant mise à jour
- src/backend/modules/backup/schedule.ts, schedule-store.ts, reminder.ts
- src/backend/modules/backup/synced-folder.ts, SyncedFolderNotice.tsx
- la page Sauvegarde : programmation et liste des copies ; ReminderBanner.tsx
- docs/exploitation/ (guide DSI)

Partagés avec un autre chantier (zone limitée) :

- La page Sauvegarde : Chiffrement y touche les champs du mot de passe de la copie.
- src/main/main.ts : seulement l'emplacement proposé par défaut (FSE-07).

À ne pas modifier (autre chantier) :

- src/backend/modules/backup/crypto.ts et la zone de la clé dans archive.ts (Chiffrement)
- src/renderer/shell/Welcome.tsx (Premiers pas)
- src/backend/app/tech-log.ts et src/main/crash-log.ts (Qualité du code, FSE-13)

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

### RCD-09 — Les copies d'avant mise à jour ne sont jamais effacées et sont relues en entier à chaque affichage

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Garder les 3 dernières copies d'avant mise à jour, effacer les plus anciennes seulement après une mise à jour réussie, geste « Supprimer cette copie ». NE PAS alléger leur contrôle (voir la note).
- Note de la contre-vérification : Correction retenue par la contre-vérification : NE PAS alléger le contrôle des copies (choix voulu, audit ARCH-001, backup/index.ts:250-252). Effacer les plus anciennes copies.
- Constat : Chaque mise à jour qui porte une migration écrit une copie complète dans files/backup/auto. Aucune rotation ni suppression n'existe. La liste des copies automatiques vérifie entièrement chaque archive à chaque appel.
- Preuve relevée : src/backend/modules/backup/index.ts:130-137 (écriture « avant-migration-… ») ; liste des méthodes backup.* (index.ts:317-642) : aucune suppression de copie automatique ; index.ts:245-258 (listAutomatic appelle inspectArchive sur chaque fichier) ; archive.ts:884-907 (inspectArchive = verifyArchive complet, déchiffrement et empreintes).
- Correction proposée par l'expert : Garder les 3 dernières copies d'avant mise à jour (rotation après une mise à jour réussie), avec un geste « Supprimer cette copie ». Dans listAutomatic, lire seulement le manifeste (readArchiveManifest) et réserver la vérification complète au bouton « Vérifier ».
- Référentiel : ISO/IEC 25010 efficacité (utilisation des ressources) ; RGPD minimisation

### FSE-11 — Les sauvegardes avant mise à jour de la base ne sont jamais purgées et ne s'ouvrent que sur ce poste

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Même sujet que RCD-09 : une seule règle de conservation (3 dernières).
- Constat : Avant chaque migration de base, une sauvegarde est écrite dans files/backup/auto. Elle est chiffrée avec une clé du coffre de ce poste. Elle n'est jamais purgée.
- Preuve relevée : src/backend/modules/backup/index.ts:126-225 (backupBeforeMigrate, clé du coffre exigée, aucune rotation).
- Correction proposée par l'expert : Garder les 2 dernières seulement. Les signaler dans la page Sauvegarde. Documenter qu'elles ne remplacent pas une sauvegarde hors du poste.
- Référentiel : Règle 3-2-1 ; ISO/IEC 25010 — utilisation des ressources

### FSE-02 — La copie hors du poste dépend de l'application ouverte et d'un choix repoussable ; tout est gardé par défaut

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Faire : rattraper la sauvegarde manquée à l'ouverture suivante avec un message visible, afficher l'âge de la dernière copie hors du poste. Proposer la programmation dès la création touche D-371 ; changer la conservation par défaut (aujourd'hui tout garder) efface des copies : décisions du propriétaire, proposition seulement.
- Constat : La sauvegarde planifiée ne tourne que si le logiciel et l'espace sont ouverts. Le minuteur interne passe toutes les 5 minutes. Le lancement en arrière-plan ne peut pas ouvrir l'espace sans clé mémorisée. La planification exige le coffre du poste. Elle échoue sans lui (« aucun coffre chiffré » sous Linux). L'offre « Où garder une copie ? » peut être reportée. Toutes les sauvegardes sont gardées par défaut, sans rotation. Sur un poste neuf après restauration, la planification est désactivée.
- Preuve relevée : schedule.ts (en-tête, SCHEDULE_TICK_MS = 5 min, requireSession ligne 939) ; reminder.ts:98-111 (bannière « jamais sauvegardé » après 7 jours, report 30 jours) ; BackupPage.tsx:35 (vendredi 12 h, keepAll vrai) ; ReminderBanner.tsx:176 (keep: null). Essai S1 : après restauration, planification désactivée ; scheduleSet refusé sans coffre. Guide de sauvegarde, ligne 12 : planification « Windows non vérifié ».
- Correction proposée par l'expert : 1) Proposer la planification dès la création de l'espace, avec une cible hors du poste choisie par la DSI. 2) Tenir une rotation par défaut, par exemple 7 quotidiennes et 4 hebdomadaires. 3) Rattraper la sauvegarde manquée à l'ouverture suivante, avec un message visible. 4) Afficher l'âge de la dernière copie hors du poste dans le bandeau. 5) Permettre à la DSI d'imposer la cible et la fréquence. 6) Vérifier la planification sur Windows réel.
- Référentiel : Règle de sauvegarde 3-2-1 ; ISO/IEC 25010 — capacité de récupération ; ITIL — gestion de la continuité de service (objectif de perte maximale admissible, en anglais RPO)

### FSE-06 — Aucun guide DSI : installation silencieuse, déploiement de masse, réglages imposables, procédure de support

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau (voisin de FAB-11)
- Consigne : Faire : le guide DSI (installation silencieuse, déploiement, emplacement des données et des journaux, procédure de support). Le fichier de réglages imposés par la DSI est une nouvelle fonction : proposition.
- Constat : La documentation d'exploitation couvre l'installation, la mise à jour, la désinstallation et le déplacement. Elle ne décrit pas l'installation silencieuse ni le déploiement de masse (Intune, SCCM, stratégie de groupe). Il n'existe pas de réglages imposables par la DSI. Il manque aussi une procédure de support, l'emplacement des journaux pour le support et des objectifs de restauration.
- Preuve relevée : docs/exploitation/ : INSTALLER, DESINSTALLER, DEPLACER, METTRE_A_JOUR, MISES_A_JOUR, RECETTE_WINDOWS_11, microsoft-365-dsi. Les options /S et /LIBREOFFICE=0|1 existent (build/installer.nsh:46) mais ne sont pas documentées. electron-builder.yml:166 perMachine: false et :171 allowToChangeInstallationDirectory: true : installation par compte dans %LOCALAPPDATA%, souvent bloquée par AppLocker. En mode /S, le désinstalleur ne supprime pas %APPDATA%\Project OS.
- Correction proposée par l'expert : Rédiger un guide DSI : commandes silencieuses, mode « tous les utilisateurs », règles AppLocker, emplacement des données et des journaux, fichier de réglages imposés (cible de sauvegarde, fréquence, mode arrière-plan), procédure de support en 5 étapes, objectifs de perte et de délai de restauration.
- Référentiel : ITIL — gestion des mises en production et du déploiement, gestion des connaissances

### FSE-07 — Avec Documents dans OneDrive, l'emplacement proposé reste synchronisé ; le bouton bleu passe outre l'avertissement

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Faire : quand Documents est synchronisé, proposer d'abord le dossier local et demander une confirmation explicite pour créer dans le dossier synchronisé. L'emplacement imposé par la DSI suit la proposition de FSE-06.
- Constat : L'emplacement par défaut est Documents\Project OS. Quand la DSI redirige Documents vers OneDrive, cet emplacement est synchronisé. Le logiciel avertit et propose un dossier local, mais la création dans OneDrive reste possible. Le dossier local proposé (<profil>\Project OS) n'est souvent pas couvert par les sauvegardes de la DSI.
- Preuve relevée : Essai S6 (variable OneDriveCommercial) : capture s6-01 avec le bouton « Utiliser /root/Project OS/Espace DSI » ; capture s6-02, espace créé dans OneDrive. Code : main.ts:755 (emplacement par défaut), synced-folder.ts suggestLocalAlternative, SyncedFolderNotice.tsx:57.
- Correction proposée par l'expert : Quand Documents est synchronisé, proposer directement le dossier local, avec la sauvegarde planifiée activée vers OneDrive ou un partage. Demander une confirmation explicite pour créer dans un dossier synchronisé. Permettre à la DSI d'imposer l'emplacement.
- Référentiel : ISO/IEC 25010 — fiabilité ; règle 3-2-1

### NOV-03 — Copie de sécurité : un 2e puis un 3e mot de passe (8 caractères contre 12) si « Se souvenir » reste décoché

- Gravité : Majeure · effort estimé : M · traitement : **dépend d'une décision du propriétaire (ne pas coder)**
- Déjà relevé aux audits précédents : Nouveau (lié à PAR-09, DON-01)
- Consigne : Ne pas traiter (décision du propriétaire, D-371 et D-315).
- Note de la contre-vérification : Contre-vérification : garder le mot de passe de l'espace malgré « Se souvenir » décoché contredit D-371 et D-315 (postes prêtés). Décision du propriétaire.
- Constat : « Se souvenir sur ce poste » est décoché par défaut et caché sous « Changer l’emplacement ou votre nom ». Conséquence : dès le premier projet, le cadre « Où garder une copie de cet espace ? » demande un « Mot de passe de la copie » (8 caractères minimum). La page Sauvegarde et restauration demande encore un « Mot de passe de la sauvegarde » (8 caractères). Le mot de passe de l’espace exige 12 caractères et refuse les mots courants ; ceux des copies non. Le bouton « Choisir le dossier de la copie… » est grisé sans dire pourquoi.
- Preuve relevée : Captures 51-ma-journee-proposition-copie.png et 48-sauvegarde.png ; src/renderer/shell/Welcome.tsx:72-73 (wsRemember = false), :78 (options repliées), :173-177 ; docs/decisions/D-371.md (« décoché, un mot de passe propre à la copie est demandé »).
- Correction proposée par l'expert : 1) À la création, garder en mémoire le mot de passe de l’espace pour la seule proposition de copie, même si « Se souvenir » est décoché. 2) Dans le cadre et dans la page Sauvegarde, cocher d’office « Protéger la copie avec le mot de passe de l’espace (recommandé) » ; ne montrer les deux champs que si la case est décochée. 3) Appliquer aux copies la même règle que l’espace (src/core/domain/workspace-password.ts). 4) Sous un bouton grisé, écrire la raison (« Saisissez d’abord le mot de passe »).
- Référentiel : ISO 9241-110 (tolérance aux erreurs, conformité aux attentes) ; Bastien et Scapin : charge de travail (charge mnésique), homogénéité ; Nielsen 4 (cohérence)
