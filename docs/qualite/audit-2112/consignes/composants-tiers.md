# Consigne de chantier — Composants tiers et mises à jour

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `composants-tiers` · lots suivants
- Branche : `claude/audit2112-composants-tiers`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2, effort élevé : intégrité de ce qui est livré et de l'avis de mise à jour.
- But : Savoir exactement ce qui est livré, le dire dans l'application, et ne pas se laisser servir un vieux composant ou un vieil avis de mise à jour.

## Ordre de travail

1) EFC-13 et EFC-06 (avis de licence, liste des composants livrés). 2) EFC-09 et SAP-14. 3) Demandes Dependabot 146, 147 et 148. 4) EFC-07 : proposition seulement.

## Fichiers

Attribués à ce chantier :

- scripts/ de fabrication et de contrôle du paquet (`check-package.mjs`, `check-licenses.mjs`, `dependency-scopes.mjs`, `dist-*.mjs`), electron-builder.yml, build/installer.nsh (lecture pour EFC-07)
- resources/LOGICIELS-LIBRES.txt, docs/DEPENDENCIES.md
- src/core/providers/localStt.ts et src/backend/modules/providers/ pour le modèle de transcription (EFC-09)
- src/main/updates/ (avis et clés), scripts/update/ (SAP-14)
- l'onglet « Logiciels libres » de l'aide (src/renderer/features/help/)
- package.json et package-lock.json (Dependabot)

Partagés avec un autre chantier (zone limitée) :

- .github/workflows/fabrication-installateur.yml : seulement publier la liste des composants avec l'installateur
- src/main/main.ts : rien, sauf un appel d'une ligne si SAP-14 l'exige

À ne pas modifier (autre chantier) :

- scripts/build.mjs : le chargement de l'interface (Interface servie par app://)
- docs/guide/ hors de la page des logiciels libres (Mots et messages)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (après la fusion de la demande 166). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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

## Demandes Dependabot

146 (outils), 147 (lucide-react), 148 (imapflow) : relis les notes de version, vérifie les licences et les essais touchés, puis reprends ces montées dans ta propre demande si elles sont saines. Ne fusionne pas les demandes de Dependabot : elles se ferment d'elles-mêmes. Pas de saut de version majeure. Jamais `npm audit fix`.

## Constats à traiter

### EFC-06 — Moyenne, effort estimé M

- Constat : Aucune liste normalisée des composants livrés ; tout est déclaré en développement, donc les outils standards ne voient aucun composant livré.
- Preuve relevée (21/12) : package.json : 0 dépendance, 31 de développement ; aucune mention de SBOM ni CycloneDX dans scripts, docs et workflows.
- Correction proposée par l'expert : Produire un SBOM CycloneDX à chaque construction, limité à SHIPPED et complété des composants hors npm ; le livrer et le publier avec l’installateur.
- **Note de la coordination** : format CycloneDX, produit par la fabrication sans composant nouveau obligatoire si un script court suffit ; composants hors npm compris (Java embarqué, LibreOffice, moteur de transcription, lecteurs). Évalue la licence avant d'ajouter un outil (`CLAUDE.md`).

### EFC-13 — Mineure, effort estimé S

- Constat : Les avis de licence des composants npm ne sont que dans app.asar ; le fichier lisible renvoie ailleurs.
- Preuve relevée (21/12) : electron-builder.yml:9-10 ; resources/LOGICIELS-LIBRES.txt:23 (React, pdf.js, Lexical absents).
- Correction proposée par l'expert : Copier THIRD_PARTY_NOTICES.txt dans resources/ ; corriger la ligne 23 ; onglet « Logiciels libres » dans l’Aide.

### EFC-09 — Mineure, effort estimé S

- Constat : Le modèle Whisper se télécharge depuis la branche mobile « main » d’un dépôt personnel ; ensuite seule la taille est revérifiée.
- Preuve relevée (21/12) : src/core/providers/localStt.ts:52,58,64 (resolve/main) ; localModel.ts:56-64. Gravité revue : empreinte contrôlée au téléchargement.
- Correction proposée par l'expert : Pointer une révision figée ou l’archive k2-fsa déjà épinglée ; prévoir une adresse de secours.

### SAP-14 — Mineure, effort estimé S

- Constat : L’avis de mise à jour n’a pas de date de péremption : une source compromise peut resservir un ancien avis et cacher un correctif.
- Preuve relevée (21/12) : updater.ts:277-301 ; trusted-keys.ts:20 (mise à jour éteinte).
- Correction proposée par l'expert : Ajouter un champ signé expiresAt (30 jours) ; garder la plus haute version vue et alerter si l’avis lu est plus ancien.
- **Note de la coordination** : la mise à jour automatique est éteinte tant qu'aucune clé de publication n'existe (D-338) : la garde se code et s'essaie avec des clés d'essai générées, sans l'allumer.

### EFC-07 — Moyenne, effort estimé M

- Constat : LibreOffice livré est extrait dans le profil, hors de Windows Installer : les outils de mise à jour de la DSI ne le voient pas.
- Preuve relevée (21/12) : build/installer.nsh:207 (msiexec /a), :54 (dossier sous LOCALAPPDATA) ; choix D-341 ; aucune mise à jour active (trusted-keys.ts:20).
- Correction proposée par l'expert : Garder D-341 mais inscrire LibreOffice dans la liste des programmes du compte avec sa version ; l’afficher dans « À propos » et le SBOM ; avertir après 90 jours.
- **Note de la coordination** : **ne code pas** : le choix D-341 (LibreOffice dans le profil) appartient au propriétaire. Écris deux options au plus, en français simple.
