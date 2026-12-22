# Consigne de chantier — Essayer l'application sur un vrai dossier partagé Windows

Préparation des dossiers de projet (`docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md`, section 3 et question 8). Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `essai-dossier-partage`
- Branche : `claude/essai-dossier-partage` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen. Niveau 2 : essais et un flux GitHub, aucun code du produit.
- But : savoir tôt, sans le poste du propriétaire, ce qui marche et ce qui casse quand l'application écrit sur un partage réseau Windows, avant de construire la suite des dossiers de projet.

## Travail

1. Un flux GitHub **lancé à la main seulement** (jamais programmé, jamais à chaque demande), sur une machine Windows gratuite : il crée un vrai partage (SMB) sur la machine et l'emploie par son adresse réseau et par un lecteur associé. Pour deux postes différents, ajoute une machine Linux avec un serveur de partage et deux montages séparés, si c'est faisable sans service extérieur.
2. Mesure, avec les fonctions **du produit** et non des copies : écriture sûre d'un fichier (nom provisoire puis renommage, y compris par-dessus un fichier existant), renommage d'un dossier (le verrou en dépend), contrôle « joignable » et son délai, dossier des documents partagé (D-33) avec ses parcours existants, sauvegarde vers le partage puis relecture, Espace de travail posé sur le partage (signalé, jamais conseillé).
3. Cas difficiles : fichier tenu ouvert par un autre programme ; partage coupé pendant une écriture puis rétabli ; disque plein ; chemins de plus de 260 signes ; accents, majuscules et noms interdits ; droits de lecture seule ; retard avec lequel un poste voit ce qu'un autre vient d'écrire ou de renommer ; durée d'une copie de 200 fichiers.
4. Écris les résultats dans un document neuf `DOSSIER_RESEAU_ESSAIS.md` (dossier `docs/conception`) : tableau « geste, attendu, constaté, preuve (numéro du passage) », puis **les règles à suivre** par les chantiers des dossiers de projet, courtes et vérifiables. Dis ce que cet essai ne prouve pas (vrai serveur de l'entreprise, antivirus, droits du domaine, coupure de réseau réelle).
5. Un défaut du produit : décris-le avec le geste, le résultat et la cause ; ne le corrige pas, préviens-moi.

## Fichiers

Attribués à ce chantier : un flux neuf dans .github/workflows/, un dossier d'essais à part dans tests/ (hors des suites lancées à chaque demande), un document neuf `DOSSIER_RESEAU_ESSAIS.md` (dossier `docs/conception`), une ligne dans `docs/DEVELOPMENT.md`.

À ne pas modifier : `src/`, les flux existants, leurs réglages.

Deux repères. Un flux neuf ne peut être lancé à la main que s'il existe déjà dans `main` : pendant la mise au point, ajoute ta branche à son déclencheur `push`, et retire-la avant de rendre. Les fichiers déposés par un flux ne sont pas lisibles depuis une session : imprime les résultats dans le journal du passage.

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins `99899410b`, fusion de la demande 180). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »).

## Compte rendu attendu en plus

En tête, trois phrases pour rémis : ce qui marche sur un dossier partagé, ce qui ne marche pas, ce qu'il restera à essayer chez lui.
