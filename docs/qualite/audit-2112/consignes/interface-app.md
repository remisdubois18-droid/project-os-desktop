# Consigne de chantier — Interface servie par app://

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `interface-app` · lots suivants
- Branche : `claude/audit2112-interface-app`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2, effort élevé : sécurité, confiance de toutes les fenêtres.
- But : Que l'interface ne soit plus une page de fichier local avec des droits étendus, sans rien changer pour la personne qui utilise l'application.

## Ordre de travail

1) Servir l'interface par un protocole propre. 2) Adapter la confiance des origines, l'écran public et la règle de contenu. 3) Couper le fusible et l'ajouter au contrôle du paquet. 4) Vérifier que ce que l'interface gardait dans son profil est repris.

## Fichiers

Attribués à ce chantier :

- src/main/trust.ts et ses essais
- src/main/main.ts : création des fenêtres, chargement des pages, filtre du réseau
- l'écran public (src/main/public-screen.ts) et la lecture des PDF (src/main/pdf-text-host.ts)
- la règle de contenu (CSP) des pages, scripts/build.mjs pour le chargement de l'interface
- la liste des fusibles attendus dans scripts/check-package.mjs

Partagés avec un autre chantier (zone limitée) :

- src/main/main.ts : la zone du verrouillage et de la mise en veille est à Verrouillage ; la fermeture (`close-flush.ts`) ne change pas
- scripts/check-package.mjs : seulement la ligne du fusible (Composants tiers tient le reste)

À ne pas modifier (autre chantier) :

- src/preload/ : pas de nouvelle méthode sans nécessité ; Verrouillage y travaille
- src/renderer/features/ : aucun écran à changer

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

## Points à ne pas oublier

- Changer d'origine change l'endroit où le navigateur range ce que l'interface garde sur le poste (thème, tailles de colonnes, préférences) : fais l'inventaire (`localStorage`, `IndexedDB`), reprends ces valeurs une seule fois au premier lancement, avec un essai parti d'un profil d'avant.
- Toutes les fenêtres : principale, écran public, lecture des PDF, impression et exports, diapositives. Les parcours `tests/e2e/` lancent l'application non empaquetée : garde un seul mode de chargement pour les deux si possible, sinon essaie les deux.
- Vérifie dans la documentation d'Electron de la version du dépôt : `protocol.registerSchemesAsPrivileged`, `protocol.handle`, chemins hors du dossier de l'interface refusés (essai avec `..` et un chemin encodé).
- Le paquet Linux se fabrique dans ce conteneur (`npm run dist:linux`) ; le contrôle final refuse l'absence des composants facultatifs, c'est connu. Lance le paquet produit pour vérifier l'interface et le fusible.

## Constats à traiter

### SAP-11 — Mineure, effort estimé M

- Constat : L’interface est servie par file:, et le fusible GrantFileProtocolExtraPrivileges n’est ni coupé ni contrôlé.
- Preuve relevée (21/12) : main.ts:550 ; check-package.mjs:188-194.
- Correction proposée par l'expert : Servir l’interface par un protocole propre (app://) ; couper ce fusible et l’ajouter à EXPECTED_FUSES.
- **Note de la coordination** : choix du propriétaire (D-465) : chantier à part. Plan dans la demande n° 155, « Décisions et suites ». `GrantFileProtocolExtraPrivileges` est coupé et contrôlé dans le paquet fabriqué.
