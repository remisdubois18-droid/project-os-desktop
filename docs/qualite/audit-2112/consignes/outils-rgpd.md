# Consigne de chantier — Outils RGPD : tout ce qui concerne une personne, durées de conservation

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `outils-rgpd` · lots suivants
- Branche : `claude/audit2112-outils-rgpd`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2, effort élevé : données personnelles et effacement définitif (`CLAUDE.md` demande Opus plutôt que Fable).
- But : Répondre à une demande d'accès d'une personne, et ne pas garder un projet clos au-delà de la durée choisie, sans jamais effacer par surprise.

## Ordre de travail

1) FDP-08 option A. 2) FDP-09 option A : rubrique « Durées de conservation » et rappel. 3) FDP-09 option B : effacement à l'échéance, avec tous les garde-fous de la proposition. Une demande par étape si la première est prête avant les autres.

## Fichiers

Attribués à ce chantier :

- src/renderer/features/people/ et src/backend/modules/people/
- src/backend/modules/trash/ (effacement définitif d'un projet, D-379 ; d'un élément, D-326)
- une nouvelle rubrique « Durées de conservation » dans Paramètres et son module de la partie locale (fichiers neufs)
- docs/exploitation/RGPD.md

Partagés avec un autre chantier (zone limitée) :

- src/renderer/features/my-work/MyWorkPage.tsx : une ligne de rappel, rien d'autre (Fiches et vues transverses)
- src/backend/modules/recordings/ (règle du son et des transcriptions, D-421) : réutiliser l'aperçu et l'empreinte, ne pas changer la règle
- src/backend/modules/backup/ : seulement l'appel d'une copie de sécurité avant l'effacement

À ne pas modifier (autre chantier) :

- src/renderer/features/search/, projects/ItemEditor.tsx (Fiches et vues transverses)
- src/main/main.ts, réglages du poste (Verrouillage)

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

## Garde-fous obligatoires

- **Rien ne s'efface tant que la personne n'a pas choisi une durée puis activé l'effacement.** L'installation de la nouvelle version ne change rien à un espace existant.
- Les valeurs proposées par `RGPD.md` (30 jours, 7 jours, un an, copie gardée 30 jours) sont construites telles quelles, en un seul endroit facile à changer, et rappelées dans la demande comme points à confirmer par le propriétaire.
- Essais obligatoires : horloge avancée au-delà de l'échéance, projet rouvert, projet gelé, projet prêté, durée raccourcie, copie restaurée, effacement interrompu au milieu, chaîne du Journal encore vérifiable après l'effacement.
- Toute nouvelle table suit la règle des migrations gelées (`tests/unit/migrations-frozen.test.ts`) et dit si elle est propre au poste (`STATION_ONLY_TABLES`).
- L'étude « Espace de travail et projets » (n° 167) peut donner plus tard un dossier à chaque projet : passe par l'effacement de D-379, sans écrire un second mécanisme.

## Constats à traiter

### FDP-08 — Mineure, effort estimé M

- Constat : Aucun geste pour rassembler ou pseudonymiser les données d’une personne ; le Journal garde l’ancien nom.
- Preuve relevée (21/12) : people.ts:77-87 ; essai : après people.remove, la recherche et le Journal rendent encore le nom.
- Correction proposée par l'expert : Ajouter « Tout ce qui la concerne » (export) et « Pseudonymiser » dans la fiche d’une personne.
- **Note de la coordination** : **option A seulement** (D-469) : dans la fiche d'une personne, « Tout ce qui la concerne » cherche son nom et ses autres écritures dans les champs, commentaires, notes, comptes rendus et le Journal, montre la liste et produit un export chiffré. L'écran dit qu'une recherche par nom manque les surnoms et les fautes et que le résultat est à relire. La pseudonymisation (option B) est écartée.

### FDP-09 — Mineure, effort estimé M

- Constat : Aucune durée de conservation pour les projets clos, les personnes et le Journal ; seuls le son et les transcriptions en ont.
- Preuve relevée (21/12) : recordings.ts:64 (RETENTION_KINDS = audio, transcript).
- Correction proposée par l'expert : Rubrique « Durées de conservation » avec rappel et aperçu, en accord avec le tri des archives publiques.
- **Note de la coordination** : **options A et B** (D-469). Lis « Proposition pour le chantier suivant » dans `docs/exploitation/RGPD.md` et suis-la : aucune durée par défaut, durée minimale d'un an, délai de prévenance de 30 jours, second rappel à 7 jours, geste « geler » avec motif, copie de sécurité chiffrée juste avant, premier réglage en « annoncer seulement ».
