# Consigne de chantier — Mots et messages

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `mots-messages` · lots suivants
- Branche : `claude/audit2112-mots-messages`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen. Niveau 2 : textes de presque tous les écrans et messages d'erreur, sans changement de données.
- But : Que chaque écran et chaque message se comprenne sans connaître l'application : mots simples, un seul mot par chose, une erreur dit quoi faire.

## Ordre de travail

1) Messages d'erreur : FSE-03, FSE-04, FSE-12, FSE-14. 2) Textes précis : NOV-08, NOV-21, FDP-13, FDP-14, STU-12, STU-20, STU-21, STU-22, NOV-22. 3) NOV-04 : lexique unique, infobulles, essai qui refuse les mots bannis. **Livre 1 à 3 dans une première demande.** 4) Les nouveaux mots du propriétaire (voir plus bas) touchent presque tous les fichiers : seconde demande, à commencer seulement quand la coordination le dit, une fois les autres lots intégrés.

## Fichiers

Attribués à ce chantier :

- src/backend/util/errors.ts (`storageErrorData`), src/core/backup/errors.ts, src/backend/workspace/fs-failure.ts (messages)
- src/renderer/shell/Welcome.tsx et l'aide du mot de passe (textes seulement)
- src/renderer/features/documents/ (textes : dossier des documents, import de modèle)
- src/renderer/features/studio/ (textes : fenêtres d'import et d'export, cartes et descriptions, `mots-methodes.ts`, `labels.ts`)
- src/renderer/features/projects/MigrationPanel.tsx (textes)
- les essais de vocabulaire de tests/unit-web/ (`c2-vocabulaire`, `m1-mots-ecrans`, `vocabulaire-poste-seul`)
- docs/guide/ (mots changés)

Partagés avec un autre chantier (zone limitée) :

- src/renderer/features/studio/PackDialogs.tsx : textes seulement (Méthodes au format 2 touche la case « Signer »)
- tout autre écran : un libellé à la fois, sans toucher à la disposition ni au comportement

À ne pas modifier (autre chantier) :

- src/renderer/features/projects/ItemEditor.tsx, src/renderer/features/my-work/, reminders/, search/, raid/ (Fiches et vues transverses : NOV-11, ERG-14, ERG-15, ERG-19)
- src/renderer/features/people/ et la rubrique « Durées de conservation » (Outils RGPD)
- src/main/ et src/renderer/components/leave-guard.ts (Verrouillage)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins `6805ee36a`, fusion de la demande 165). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (les vagues 1 à 5 en ont déjà corrigé une partie, même sans le dire). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance les contrôles (`npm run typecheck`, `lint`, `lint:boundaries`, `lint:taille`, `lint:docs`) et les essais des modules touchés. La suite Vitest complète tourne sur GitHub à chaque demande : inutile de la refaire en local. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus 5.6 distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Quota : pas d'essai programmé ni récurrent, pas de passage complet répété sans raison, une seule relance d'un contrôle GitHub.
- Numéro de décision : n'en prends pas toi-même ; la coordination les attribue à l'intégration (écris le texte proposé dans la demande).
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Nouveaux mots du propriétaire (seconde demande)

Choix du 21/12/2026 : « Espace de travail », toujours écrit en entier, pour le dossier de l'application ; « volets » pour les huit parties du menu d'un projet (remplace « espaces » de D-443). À l'écran, dans l'aide et dans le guide ; les noms internes du code peuvent rester. **Ne renomme pas l'export d'un projet** : c'est la question 9 de l'étude (n° 167), encore ouverte.

## Constats à traiter

### FSE-03 — Moyenne, effort estimé S

- Constat : Un dossier devenu non modifiable donne « Erreur interne inattendue » à la création et à la sauvegarde.
- Preuve relevée (21/12) : Essai S5b (chattr +i) ; errors.ts:30-48 ne traduit pas SQLITE_CANTOPEN, EACCES, EPERM, EBUSY.
- Correction proposée par l'expert : Ajouter ces codes à storageErrorData avec un message qui dit quoi vérifier : droits, partage, antivirus.

### FSE-04 — Mineure, effort estimé S

- Constat : Une sauvegarde abîmée donne le même message qu’un mauvais mot de passe.
- Preuve relevée (21/12) : Essai S2, capture s2-01 ; crypto.ts (message unique voulu) ; blocs de 4 Mio.
- Correction proposée par l'expert : Au-delà d’un bloc, dire « mot de passe juste, fichier abîmé » quand le premier bloc s’ouvre.

### FSE-12 — Mineure, effort estimé S

- Constat : Une sauvegarde de plus de 4 Go vers une clé FAT32 échoue sans explication.
- Preuve relevée (21/12) : core/backup/errors.ts sans EFBIG ; non essayé.
- Correction proposée par l'expert : Traduire EFBIG et vérifier le format de la cible avant d’écrire.

### FSE-14 — Mineure, effort estimé S

- Constat : Base absente ou manifeste absent : messages sans étape suivante, le second est faux.
- Preuve relevée (21/12) : Essai S8, captures s8-base-absente et s8-manifeste-absent.
- Correction proposée par l'expert : Proposer « Restaurer une sauvegarde » ; dire quel fichier manque.

### NOV-08 — Moyenne, effort estimé S

- Constat : Mot de passe refusé : le même message affiché deux fois sur 8 lignes, phrase « pas les fichiers du dossier » obscure.
- Preuve relevée (21/12) : Capture 03-mdp-differents ; Welcome.tsx:411 ; password-strength.tsx:28.
- Correction proposée par l'expert : Un seul message sous le champ, compteur de caractères, phrase « Notez-le sur papier ».
- **Note de la coordination** : Premiers pas (n° 157) et Chiffrement (n° 150) ont changé l'écran de création : vérifie d'abord ce qui reste.

### NOV-21 — Mineure, effort estimé S

- Constat : Réouverture : le chemin complet du dossier est affiché dans la phrase d’accueil.
- Preuve relevée (21/12) : Capture 50-reouverture ; Welcome.tsx:549.
- Correction proposée par l'expert : « Ouvrir “Projets DSI” : saisissez votre mot de passe » ; chemin dans « Détails ».
- **Note de la coordination** : même remarque que NOV-08.

### FDP-13 — Mineure, effort estimé S

- Constat : La page « Dossier des documents » affirme un contrôle des droits par projet qui n’existe plus.
- Preuve relevée (21/12) : FolderSettings.tsx:246 ; droits retirés par D-312.
- Correction proposée par l'expert : Écrire que les documents y sont lisibles par toute personne qui accède au dossier.

### FDP-14 — Mineure, effort estimé S

- Constat : L’écran de création dit le dossier protégé par le mot de passe, puis que les fichiers du dossier ne sont pas chiffrés.
- Preuve relevée (21/12) : Welcome.tsx:393 et 411.
- Correction proposée par l'expert : Une seule phrase juste : le mot de passe chiffre les données des projets, les fichiers joints restent lisibles.
- **Note de la coordination** : même remarque que NOV-08 ; dis la vérité du code actuel (données chiffrées, fichiers joints lisibles).

### STU-12 — Moyenne, effort estimé M

- Constat : Des clés internes paraissent dans les écrans et messages (« chef_projet », « builtin.simple 1.13.0 », « budget_inexistant »).
- Preuve relevée (21/12) : Captures s4-01b et s7-03 ; journaux s4 et s6.
- Correction proposée par l'expert : Libellés dans les messages, clés dans un volet replié ; contrôle de la liaison dès son choix.

### STU-20 — Mineure, effort estimé S

- Constat : Les fenêtres d’import parlent encore de partage « avec l’équipe ».
- Preuve relevée (21/12) : PackDialogs.tsx:212, 218 et 277.
- Correction proposée par l'expert : Retirer ces mentions tant que le partage n’existe pas.

### STU-21 — Mineure, effort estimé S

- Constat : Descriptions de 90 à 100 mots, guillemets imbriqués, mots qui changent d’un écran à l’autre.
- Preuve relevée (21/12) : Captures s2-06 et s4-01b ; journal s7.
- Correction proposée par l'expert : 25 mots par carte avec « En savoir plus » ; lexique unique.

### STU-22 — Mineure, effort estimé S

- Constat : La fenêtre d’import de modèle énumère 31 extensions de fichier.
- Preuve relevée (21/12) : Capture s6-02.
- Correction proposée par l'expert : Écrire « Document Word, tableur ou présentation », liste complète repliée.

### NOV-22 — Mineure, effort estimé S

- Constat : 17 phrases affichées dépassent 25 mots, jusqu’à 44 mots.
- Preuve relevée (21/12) : Analyse de tour-complet.txt (71 écrans).
- Correction proposée par l'expert : Réécrire en phrases de moins de 20 mots ; contrôle de longueur dans les essais.

### NOV-04 — Majeure, effort estimé L

- Constat : Jargon jamais expliqué : élément 152 fois, registre 43, migration 20, jalon 19, plus RAID, criticité, Publier.
- Preuve relevée (21/12) : Relevé de 71 écrans ; MigrationPanel.tsx:548 ; budget.ts:294.
- Correction proposée par l'expert : Fichier unique de libellés, infobulles pour les mots métier gardés, essai qui refuse les mots bannis.
- **Note de la coordination** : le vocabulaire validé par le propriétaire le 18/12 (`docs/guide/LEXIQUE.md` et D-462 : « Éléments réutilisables », « fichier de méthode », « carte » gardé au Kanban) fait foi ; ne change pas un mot déjà choisi. Les mots métier gardés (jalon, criticité, RAID…) reçoivent une infobulle, pas un remplacement.
