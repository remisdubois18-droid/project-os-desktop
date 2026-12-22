# Consigne de chantier — Verrouillage de l'Espace de travail

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `verrouillage` · lots suivants
- Branche : `claude/audit2112-verrouillage`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2, effort élevé : sécurité et risque de perdre une saisie en cours.
- But : Qu'un poste laissé ouvert ne donne pas accès à tout, sans jamais perdre ce que la personne était en train d'écrire.

## Ordre de travail

1) Garde commune : enregistrer ou mettre en copie de secours toute saisie en cours avant de fermer l'espace. 2) Verrouillage au verrouillage de Windows et à la mise en veille. 3) Verrouillage après inactivité, réglable. 4) Écran de reprise.

## Fichiers

Attribués à ce chantier :

- src/main/main.ts et src/main/background.ts (zone du verrouillage)
- src/backend/app/settings.ts (nouveau réglage du poste) et l'écran où il se règle
- src/renderer/components/leave-guard.ts, src/preload/preload.ts (demande de mise à l'abri des saisies)

Partagés avec un autre chantier (zone limitée) :

- src/renderer/features/meetings/common.ts : la copie de secours à la fermeture vient d'être corrigée par Données personnelles ; pars de cette version et réutilise-la
- src/renderer/shell/Welcome.tsx : seulement l'écran de reprise après verrouillage

À ne pas modifier (autre chantier) :

- src/renderer/features/projects/ItemEditor.tsx (Fiches et vues transverses)
- src/renderer/features/people/, src/backend/modules/trash/ (Outils RGPD)
- src/backend/workspace/lock.ts (verrou du dossier, D-471 : autre sujet)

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

## Règles du verrouillage

- **Commence après l'arrivée dans `main` de la correction de la copie de secours** (chantier Données personnelles, intégrée avec la demande 166). Tu peux lire, préparer le plan et écrire les essais avant.
- Verrouiller = fermer l'Espace de travail et effacer la clé de la mémoire, comme une fermeture normale ; pas un simple écran posé par-dessus.
- Une saisie en cours n'est jamais perdue : enregistrée, ou mise en copie de secours chiffrée et proposée à la réouverture. Si la mise à l'abri échoue, l'espace ne se verrouille pas et l'écran le dit au retour.
- Seulement pour un espace dont le mot de passe est demandé à chaque ouverture : avec « Se souvenir sur ce poste », verrouiller n'apporte rien ; dis-le dans le réglage.
- Le rappel de 9 h garde son invitation sans détail (D-316) ; une sauvegarde programmée manquée est rattrapée à la réouverture (existant).
- Essai dans l'application assemblée : texte tapé, verrouillage simulé, réouverture, texte retrouvé ; recherche du texte en clair hors de la base.
- L'étude n° 167 demande qu'un dépôt de projet se fasse un jour avant le verrouillage : laisse un point d'appel unique « avant de fermer », sans rien construire de plus.

## Constats à traiter

### FDP-04 — Moyenne, effort estimé M

- Constat : Fermer la fenêtre laisse l’espace ouvert et déchiffré ; aucun verrouillage à l’inactivité ni au verrouillage de Windows.
- Preuve relevée (21/12) : settings.ts:45 (backgroundMode vrai) ; aucun powerMonitor dans src/main ; essai : fenêtre rouverte sans mot de passe. Choix D-316.
- Correction proposée par l'expert : Fermer l’espace sur lock-screen et suspend, et après 15 min d’inactivité ; garder l’invitation sans nombre de D-316.
- **Note de la coordination** : le propriétaire a choisi « Verrouiller » (D-465, revient sur D-316). Plan écrit dans la demande n° 155 : (a) garde des saisies de l'écran et préchargement ; (b) réglage « Verrouiller après … minutes », 15 par défaut, « jamais » possible ; (c) `powerMonitor` (`lock-screen`, `suspend`, inactivité) ; (d) aucun verrouillage pendant un enregistrement, une projection ou une sauvegarde.
