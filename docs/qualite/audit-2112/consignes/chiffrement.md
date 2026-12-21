# Consigne de chantier — Chiffrement et secrets

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `chiffrement` · vague 1
- Branche : `claude/audit2112-chiffrement`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Sécurité et structure des données chiffrées : `CLAUDE.md` demande Opus en effort élevé plutôt que Fable pour la sécurité.
- But : Fermer les deux portes d'entrée faibles vers les données (copie de sécurité trop facile à ouvrir, fichier d'échange en clair) et préparer, par une proposition, le chiffrement des fichiers de l'espace.

## Ordre de travail

1) FDP-02, RCD-03, ERG-17, SAP-05, SAP-07 (copie de sécurité). 2) EFC-12. 3) Proposition FDP-01 au propriétaire, puis code une fois la réponse donnée. 4) Proposition commune FDP-03, RCD-13, FSE-10 ; proposition FDP-11.

## Fichiers

Attribués à ce chantier :

- src/backend/modules/backup/crypto.ts
- src/core/contracts/api/backup.ts (règle du mot de passe de la copie)
- src/core/domain/workspace-password.ts
- src/core/contracts/api/vault.ts, src/renderer/features/vault/
- src/backend/modules/projectfile/ (sauf la garde des chemins, voir Durcissement), src/core/contracts/api/projectfile.ts et les écrans du fichier d'échange
- scripts/update/keygen.mjs, docs/exploitation/MISES_A_JOUR.md

Partagés avec un autre chantier (zone limitée) :

- src/backend/modules/backup/archive.ts : seulement la zone de la clé et du chiffrement (KEY_SECRET_ENTRY, écriture et restauration de l'archive). Fiabilité y déplace `renameWithRetrySync` ; Durcissement y lit `cleanStaleTemps`.
- src/renderer/features/backup/ (page Sauvegarde) : seulement les champs du mot de passe de la copie. Installation y touche la programmation et la conservation des copies.
- src/core/contracts/api/core.ts : seulement ce qu'exige SAP-07.
- src/main/updates/trusted-keys.ts : seulement la forme d'une clé de confiance (date de fin) pour EFC-12.

À ne pas modifier (autre chantier) :

- src/backend/workspace/keys.ts (Fiabilité ; FDP-11 en proposition seulement)
- src/backend/content-store/ (proposition seulement)
- src/renderer/shell/Welcome.tsx (Premiers pas)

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

### FDP-02 — Une copie de sécurité protégée par 8 caractères ouvre tout l'espace, car elle contient la clé brute de la base

- Gravité : Majeure · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : DON-01
- Consigne : Faire : même règle de mot de passe que l'espace (12 caractères, liste des mots courants) pour une nouvelle copie. Les copies déjà créées avec 8 caractères doivent rester restaurables. L'enveloppe double (mot de passe de la copie + clé de l'espace) change la restauration : proposition d'abord.
- Constat : La copie (.posbackup) a son propre mot de passe, de 8 caractères au minimum, contre 12 pour l'espace. Elle se lit sans le mot de passe de l'espace. La copie programmée garde son mot de passe dans le coffre du poste. Ce mot de passe faible devient donc une seconde porte d'entrée vers toutes les données.
- Preuve relevée : src/core/contracts/api/backup.ts:29 (min(8)) contre src/core/domain/workspace-password.ts:12 (WORKSPACE_PASSWORD_MIN = 12). Essai fdp03 : backup.create accepte le mot de passe « password ». backup.inspect avec ce seul mot de passe rend le nom de l'espace, son créateur et la liste des migrations : la base a donc été déchiffrée. Écran « Sauvegarde et restauration » (capture 08) : « 8 caractères minimum ».
- Correction proposée par l'expert : Imposer la même règle que l'espace (workspacePasswordProblem, 12 caractères, liste des mots courants) dans backupPassword. Mieux : dans src/backend/modules/backup/crypto.ts, envelopper la clé de l'archive à la fois par le mot de passe de la copie et par la clé de l'espace. La restauration demande alors aussi le mot de passe de l'espace, sauf choix explicite « copie autonome ».
- Référentiel : RGPD art. 32 ; CNIL, recommandation mots de passe (délibération 2022-100) ; ANSSI, hygiène informatique, mesures 10 et 37 (sauvegardes)

### RCD-03 — La copie de sécurité chiffrée contient la clé de la base : son seul mot de passe ouvre tout l'espace

- Gravité : Majeure · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : DON-01
- Consigne : Doublon de FDP-02. Vérifie d'abord dans `docs/decisions` si la copie doit pouvoir être restaurée sans le mot de passe de l'espace (copie « autonome »). Si aucune décision ne l'impose, retire la clé brute de l'archive ; sinon, proposition. Les anciennes copies (qui contiennent l'entrée) doivent rester restaurables.
- Constat : Quand une sauvegarde est chiffrée par un mot de passe, l'archive contient aussi la clé de données de l'espace en clair (dans le contenu chiffré). Le mot de passe de la copie suffit donc pour lire toute la base.
- Preuve relevée : src/backend/modules/backup/archive.ts:430-433 (keySecretRaw = clé de l'espace en hexadécimal) et :466 (ajout de KEY_SECRET_ENTRY dans l'archive).
- Correction proposée par l'expert : Ne pas écrire KEY_SECRET_ENTRY. À la restauration, demander le mot de passe de l'espace (fichier de clé déjà présent dans l'archive) ou la clé gardée sur le poste. Si l'entrée sert aux sauvegardes automatiques, la chiffrer par la clé du coffre du poste seulement.
- Référentiel : Sécurité des données au repos ; ISO/IEC 25010 sécurité (confidentialité)

### ERG-17 — Cinq mots de passe aux règles différentes (12 caractères pour l'espace, 8 pour copie, coffre, journal, dossier), sans récupération

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau (voisin de PAR-14, VIS-19, DON-01)
- Consigne : Faire : règle alignée sur 12 caractères, message sous le bouton grisé, message d'erreur de l'accueil affiché une seule fois. « Utiliser le mot de passe de l'espace par défaut » dépend de NOV-03 (décision).
- Constat : L’écran d’accueil exige 12 caractères pour l’espace. La page Sauvegarde exige un autre mot de passe de 8 caractères. Le bouton « Créer une sauvegarde… » reste grisé sans dire pourquoi. Le message d’erreur de l’accueil est affiché deux fois.
- Preuve relevée : Captures a01-accueil-erreur-mdp.png et p10-creer-sauvegarde.png regardées.
- Correction proposée par l'expert : Proposer par défaut « Utiliser le mot de passe de l’espace », avec un choix pour en donner un autre. Aligner la règle sur 12 caractères. Écrire sous le bouton grisé : « Saisissez et confirmez le mot de passe ».
- Référentiel : Bastien et Scapin : homogénéité ; charge de travail (mémorisation)

### SAP-05 — Le coffre à mots de passe accepte 8 caractères courants (« azertyui »), l'espace en exige 12

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Le coffre garde les clés des IA, les mots de passe de messagerie et les jetons des connecteurs. Il demande 8 caractères, sans liste de mots courants. L'espace en exige 12 et refuse les mots courants.
- Preuve relevée : src/core/contracts/api/vault.ts:41-44 (min 8) ; src/renderer/features/vault/VaultPanel.tsx:216 (minLength 8). Essai sondes/sap-coffre.spec.ts : vault.create({ password: 'azertyui' }) accepté, fichier secrets.posvault créé (scrypt N=131072).
- Correction proposée par l'expert : Remplacer vaultPassword par la règle workspacePasswordProblem (12 caractères, liste des mots courants) de src/core/domain/workspace-password.ts, côté contrat et côté écran. Garder l'ouverture des coffres existants avec un mot de passe plus court, et proposer d'en changer.
- Référentiel : OWASP ASVS 4.0.3 V2.1.1 et V2.1.7 ; ANSSI, recommandations relatives à l'authentification multifacteur et aux mots de passe (2021), R21

### SAP-07 — Le pont crée un espace sans mot de passe, hors du dossier des espaces, clé gardée sur le poste

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : L'écran d'accueil exige un mot de passe. Le contrat de workspace.create le laisse facultatif. Un tel espace garde sa clé sur le poste et s'ouvre sans rien demander. Sans trousseau, la clé est seulement codée en base64.
- Preuve relevée : src/core/contracts/api/core.ts:264 (password optional) ; workspace/keys.ts:598-616. Essai sondes/sap-pont.spec.ts : workspace.create hors du dossier des espaces, sans mot de passe, accepté ; workspace.keyStatus = {passwordSet:false, remembered:true, protection:'none'} ; workspace-keys.json contient la clé en base64.
- Correction proposée par l'expert : Rendre password obligatoire dans le schéma de workspace.create et backup.restore. Garder le cas « sans mot de passe » pour la seule conversion d'un espace antérieur, dans une méthode interne non exposée à l'écran.
- Référentiel : OWASP ASVS 4.0.3 V1.4.4 et V6.1.1

### EFC-12 — La future clé de publication des mises à jour est écrite sans phrase de passe, sans clé de secours ni révocation

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : La mise à jour est encore éteinte (aucune clé de confiance) : il s'agit de préparer le script et la procédure, sans créer ni publier de clé.
- Constat : Le script de création écrit la clé privée Ed25519 sans phrase de passe dans le profil de la personne. Les clés de confiance sont figées dans le code, sans date de fin ni liste de révocation.
- Preuve relevée : scripts/update/keygen.mjs:24 : writeFileSync(out, privateKey.export({ type: 'pkcs8', format: 'pem' })), sans chiffrement, dans ~/.project-os-publication. src/main/updates/trusted-keys.ts:20 : TRUSTED_UPDATE_KEYS = [] (mise à jour encore éteinte).
- Correction proposée par l'expert : 1) Chiffrer la clé (export avec cipher: 'aes-256-cbc' et une phrase de passe demandée), ou la garder sur une clé matérielle (YubiKey, PIV). 2) Prévoir dès le départ deux clés de confiance, une en usage et une de secours hors ligne, et une date de fin par clé dans TrustedUpdateKey. 3) Écrire la procédure de révocation dans docs/exploitation/MISES_A_JOUR.md.
- Référentiel : ANSSI, guide de sélection d'algorithmes et de gestion des clés ; The Update Framework (TUF), rotation et clés de secours.

### FDP-01 — Le fichier d'échange d'un projet est forcément en clair et ses dépôts s'accumulent dans le dossier partagé

- Gravité : Majeure · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Commence par une proposition courte au propriétaire (chiffrement par mot de passe sur le modèle des copies, ou chiffrement pour le destinataire) car le format du fichier d'échange est difficile à changer ensuite (D-312, D-313). Code le choix retenu une fois la réponse obtenue dans cette conversation. L'effacement des dépôts lus ou périmés dans le dossier partagé peut avancer avant.
- Constat : Pour passer un projet à un collègue (D-312, D-313), le fichier .posprojet et son dépôt dans le dossier partagé exigent plain: true. Aucune option chiffrée n'existe. Le fichier contient les titres, commentaires, parties prenantes et leurs attentes, notes de réunion, documents et le Journal avec ses auteurs. Les dépôts ne sont jamais écrasés : ils s'accumulent dans le dossier partagé.
- Preuve relevée : src/core/contracts/api/projectfile.ts:337-341 et 356-359 (« plain: true est obligatoire : le fichier est en clair »). Essai fdp04 : projectfile.build sans plain renvoie « Le fichier du projet est en clair… Confirmez ». Avec plain, le fichier est du JSON en clair (« New Line Delimited JSON text data ») et contient 10 marques canari sur 11 (ACT, COM, PP, PPATT, NOTES, REU, PRJ, PERS, DOCTITRE, DOCCONTENU). Seule la note privée (PRIV) est absente.
- Correction proposée par l'expert : Chiffrer le fichier de projet par défaut. Dans src/backend/modules/projectfile, réutiliser le format POSENC des sauvegardes avec un mot de passe de 12 caractères au moins, transmis hors du dossier partagé. Mieux : chiffrer pour le destinataire avec une clé publique X25519, à côté de la clé de signature déjà échangée (ProjectSignerRecognized), puis AES-256-GCM. Garder le mode en clair derrière une case « Je comprends » et effacer les dépôts lus ou périmés dans le dossier réservé.
- Référentiel : RGPD art. 5.1.f, 25 et 32 ; CNIL, guide de la sécurité des données personnelles (fiche « Chiffrer, garantir l'intégrité ») ; ANSSI, hygiène informatique, mesure 24 (chiffrer les données sensibles transmises)

### FDP-03 — Documents, comptes rendus et son des réunions restent en clair dans files/, en double, avec le titre dans le nom

- Gravité : Moyenne · effort estimé : L · traitement : **proposition seulement (ne pas coder sans accord du propriétaire)**
- Déjà relevé aux audits précédents : DON-02 (élargi au compte rendu et au son)
- Consigne : Chiffrer le magasin de fichiers est un changement de structure des données : écris la proposition (format, migration des espaces existants, effet sur la taille, sur l'aperçu et sur la restauration). Les mesures « en attendant » de la correction peuvent être proposées à part.
- Note de la contre-vérification : La partie « indexation par Windows Search » est déduite, non vérifiée (essais sous Linux) : à garder pour la recette Windows.
- Constat : Après l'essai du canari, le dossier de l'espace contient en clair : le document déposé en deux exemplaires, avec son titre dans le nom ; le compte rendu publié, recopié en Word comme pièce jointe en deux exemplaires (files/meetings et files/.contents) ; le fichier audio de la réunion (WAV). Les notes de séance, chiffrées dans la base, deviennent lisibles dès qu'on exporte le compte rendu sans choisir de destination.
- Preuve relevée : Arborescence relevée après fermeture (/tmp/pos-e2e-DdwMbh) : files/documents/<id>/DOC-1 Cahier CANARI-AUDIT-7319-DOCTITRE.docx et versions/v1-…docx (DOCCONTENU dans word/document.xml) ; files/meetings/<id>/…-CR-R-1-v1.docx et files/.contents/577c7e87… (marques NOTES et REU) ; files/recordings/<id>/…-audio.wav. Texte affiché : src/renderer/components/protection-scope.ts:13-14.
- Correction proposée par l'expert : Chiffrer le magasin de fichiers (src/backend/content-store/store.ts) avec une clé dérivée de la clé de l'espace (AES-256-GCM par fichier, nom = empreinte, sans titre). Déchiffrer à l'ouverture vers un dossier privé effacé à la fermeture. En attendant : ne plus écrire de pièce jointe en clair pour un export de compte rendu sans destination, nommer les fichiers par référence seule (DOC-1), et poser l'attribut « non indexé » (FILE_ATTRIBUTE_NOT_CONTENT_INDEXED) sur files/.
- Référentiel : RGPD art. 25 (protection dès la conception) et 32 ; CNIL, guide de la sécurité des données personnelles, fiche 11 (chiffrement des postes)

### RCD-13 — Documents et pièces jointes restent en clair dans le dossier de l'espace alors que la base est chiffrée

- Gravité : Moyenne · effort estimé : L · traitement : **proposition seulement (ne pas coder sans accord du propriétaire)**
- Déjà relevé aux audits précédents : DON-02
- Consigne : Doublon de FDP-03 : même proposition.
- Constat : La base est chiffrée, mais le magasin des fichiers écrit les documents et pièces jointes tels quels dans files/. Aucun chiffrement n'existe dans le magasin de contenus.
- Preuve relevée : src/backend/content-store/store.ts : aucun appel à createCipheriv ni à Posenc (recherche sur le dossier et sur src/backend/modules/documents) ; sqlite.ts:1-6 (chiffrement limité à la base).
- Correction proposée par l'expert : Chiffrer les fichiers du magasin avec une clé dérivée de la clé de l'espace (AES-256-GCM par blocs, format POSENC déjà écrit dans backup/crypto.ts), et déchiffrer à la volée pour l'aperçu et l'export. Nommer les fichiers par leur empreinte, pas par leur titre.
- Référentiel : Sécurité des données au repos ; ISO/IEC 25010 sécurité (confidentialité)

### FSE-10 — Chaque document est gardé deux fois, ce qui double la taille de l'espace et des sauvegardes

- Gravité : Moyenne · effort estimé : M · traitement : **proposition seulement (ne pas coder sans accord du propriétaire)**
- Déjà relevé aux audits précédents : DON-02
- Consigne : Le stockage unique par empreinte touche le même magasin de fichiers : traite-le dans la même proposition que FDP-03.
- Constat : Un fichier importé de 150 Mio produit une sauvegarde de 317 Mo. Le document est conservé en deux exemplaires dans l'espace.
- Preuve relevée : Essai S3 (import de 150 Mio, sauvegarde de 317 Mo). Essai S7 : 30 Mo de documents pour un dossier de 67 Mo.
- Correction proposée par l'expert : Stocker chaque contenu une seule fois, repéré par son empreinte. Les versions pointent vers ce contenu unique. Exclure les doublons de la sauvegarde.
- Référentiel : ISO/IEC 25010 — efficacité de performance (utilisation des ressources)

### FDP-11 — Mot de passe perdu sans poste qui s'en souvient : l'espace est perdu, aucune clé de secours

- Gravité : Moyenne · effort estimé : M · traitement : **dépend d'une décision du propriétaire (ne pas coder)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Clé de secours : décision du propriétaire. Écris seulement une proposition dans la demande de modification.
- Constat : La clé de données n'existe que dans project-os-key.json (protégée par le mot de passe) et, si la case est cochée, sur le poste. Il n'existe ni clé de secours imprimable ni dépôt de la clé auprès de la DSI. La seule autre voie est une copie de sécurité, ouverte par un autre mot de passe (voir FDP-02).
- Preuve relevée : src/backend/workspace/keys.ts:1-25 (deux exemplaires seulement). Message « sans lui, aucune récupération n'est possible » (capture 02). Aucune fonction de clé de secours dans src : access_recovery n'est qu'un libellé hérité (src/core/contracts/api/core.ts:91).
- Correction proposée par l'expert : À la création de l'espace, proposer une clé de secours de 24 mots, à imprimer ou à remettre à la DSI. Cette clé enveloppe la clé de données dans un troisième emplacement de project-os-key.json (format version 2). Option pour un parc géré : envelopper aussi la clé par une clé publique de recouvrement de la DSI, déployée par un réglage du poste, comme l'agent de récupération de BitLocker.
- Référentiel : RGPD art. 32.1.b et 32.1.c ; ANSSI, hygiène informatique, mesure 37 (sauvegarde et restauration)

### NOV-03 — Copie de sécurité : un 2e puis un 3e mot de passe (8 caractères contre 12) si « Se souvenir » reste décoché

- Gravité : Majeure · effort estimé : M · traitement : **dépend d'une décision du propriétaire (ne pas coder)**
- Déjà relevé aux audits précédents : Nouveau (lié à PAR-09, DON-01)
- Consigne : Ne pas traiter ici (décision du propriétaire, D-371 et D-315). Cité pour mémoire : ne rien coder qui l'anticipe.
- Note de la contre-vérification : Contre-vérification : garder le mot de passe de l'espace malgré « Se souvenir » décoché contredit D-371 et D-315 (postes prêtés). Décision du propriétaire.
- Constat : « Se souvenir sur ce poste » est décoché par défaut et caché sous « Changer l’emplacement ou votre nom ». Conséquence : dès le premier projet, le cadre « Où garder une copie de cet espace ? » demande un « Mot de passe de la copie » (8 caractères minimum). La page Sauvegarde et restauration demande encore un « Mot de passe de la sauvegarde » (8 caractères). Le mot de passe de l’espace exige 12 caractères et refuse les mots courants ; ceux des copies non. Le bouton « Choisir le dossier de la copie… » est grisé sans dire pourquoi.
- Preuve relevée : Captures 51-ma-journee-proposition-copie.png et 48-sauvegarde.png ; src/renderer/shell/Welcome.tsx:72-73 (wsRemember = false), :78 (options repliées), :173-177 ; docs/decisions/D-371.md (« décoché, un mot de passe propre à la copie est demandé »).
- Correction proposée par l'expert : 1) À la création, garder en mémoire le mot de passe de l’espace pour la seule proposition de copie, même si « Se souvenir » est décoché. 2) Dans le cadre et dans la page Sauvegarde, cocher d’office « Protéger la copie avec le mot de passe de l’espace (recommandé) » ; ne montrer les deux champs que si la case est décochée. 3) Appliquer aux copies la même règle que l’espace (src/core/domain/workspace-password.ts). 4) Sous un bouton grisé, écrire la raison (« Saisissez d’abord le mot de passe »).
- Référentiel : ISO 9241-110 (tolérance aux erreurs, conformité aux attentes) ; Bastien et Scapin : charge de travail (charge mnésique), homogénéité ; Nielsen 4 (cohérence)
