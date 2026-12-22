# Consigne de chantier — Un dossier partagé qui ne répond plus ne bloque plus l'application

Suite de l'essai sur un vrai partage Windows (demande 194, `docs/conception/DOSSIER_RESEAU_ESSAIS.md`) et de D-485. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `partage-coupe`
- Branche : `claude/partage-coupe` (ou celle que ta session impose), partie de `main` à jour, demandes 186 et 194 comprises
- Modèle et effort : Opus 5.6, effort élevé (choix d'architecture difficile à défaire, risque de perdre ou de doubler un fichier)
- But : serveur coupé ou figé, l'application répond toujours en moins d'une seconde pour tout ce qui n'est pas sur ce serveur, et elle dit juste ce qui se passe.

## Ce qui est mesuré

Partage muet : la partie locale entière attend plus de 240 secondes, même la liste des projets. Quatre contrôles sans réponse bloquent aussi le disque du poste. Les douze règles du document s'appliquent (D-490) ; la règle 1 n'est tenue nulle part pour les écritures : `probeFolderSync`, la dernière lecture de `projectfolder/access.ts` (`requireWritable`) et l'écriture qui suit sont synchrones, limite écrite et acceptée jusqu'à ces mesures.

## Étape 1 : le choix, avant le code

Écris une page dans `docs/conception/` : comment sortir les accès aux dossiers partagés de la partie locale. Compare au moins un programme à part que l'on arrête et relance, et un fil de travail (peut-on vraiment l'abandonner quand un appel Windows ne revient pas ? prouve-le par un essai). Regarde ce que `src/backend/process/` offre déjà. Dis ce que cela change pour une écriture liée à une transaction : jamais une base qui dit « enregistré » pour un fichier absent, ni un fichier écrit après que la personne a lu « échec ». Dis ce qui reste synchrone et pourquoi. Envoie-la à la coordination et attends son accord pour l'étape 2 ; pendant ce temps, avance sur l'étape 3.

## Étape 2 : la mise en œuvre

Tout accès à un dossier que la personne a choisi hors de l'Espace de travail passe par cette voie : dossier des documents (D-33), dossiers de projet, dossier `projets-partages`. Un seul passage obligé, contrôlé par `lint:boundaries` ou par un essai qui refuse un accès direct. Les sauvegardes vers un partage viennent ensuite, avec `sauvegarde-ensemble` : prévois leur besoin, ne touche pas à leur code.

## Étape 3 : les défauts relevés

1. Coupure pendant la production d'un document : le message dit « injoignable », pas « modèle illisible ».
2. Dépôt de projet interrompu : au retour du partage, le même nom est accepté ; le reste reconnu de l'application est retiré, et lui seul.
3. Fichier ouvert ailleurs : le message le dit (« ouvert par un autre programme »), l'ancien contenu est intact, et la personne peut réessayer.
4. Nom provisoire propre à chaque poste : deux postes qui écrivent ensemble ne se gênent plus.
5. Dossier réglé à la racine d'un partage : un sous-dossier, ou un message clair.
6. Nom trop long : le message le dit.
7. « Absent » et « injoignable » : jamais `existsSync` pour conclure sur un partage.

Le reste d'une sauvegarde coupée (`.posbackup-en-cours-…`) va à `sauvegarde-ensemble`.

## Essais attendus

- Rejoue `tests/reseau/` par le flux « Essai dossier partagé » (à la main, deux passages au plus : un avant de rendre, un après correction). Les écarts de ce chantier deviennent conformes.
- Des essais ordinaires, sans réseau, avec un accès simulé qui ne revient jamais : liste des projets, notes de réunion, fermeture de l'application.
- Coupure à chaque étape d'une écriture : base et fichier d'accord après le retour.
- Temps d'un geste ordinaire sur un dossier local avant et après : aucune lenteur visible.
- Un parcours à l'écran dans l'application assemblée : dossier muet, travail ailleurs, retour.

## Fichiers

Attribués à ce chantier :

- un module neuf pour l'accès borné aux dossiers partagés, src/backend/process/ si le choix le demande
- src/backend/modules/documents/folder.ts et, pour les accès au dossier partagé seulement, les services des documents
- src/backend/modules/projectfile/shared.ts et write.ts ; src/backend/modules/projectfolder/access.ts et files-io.ts
- src/backend/util/ (écriture en un geste), docs/conception/, docs/guide/, docs/guide/NOUVEAUTES.md

À ne pas modifier (autre chantier ouvert) :

- le module neuf de la copie déposée (`etat-depose`) : préviens son fil dès que ton choix est accepté, il devra s'en servir
- src/backend/modules/backup/ (`sauvegarde-ensemble`)
- src/main/trust.ts et le lancement des moteurs (`restes-securite`) : si ton programme à part se lance comme eux, reprends leur contrôle

## Règles d'écran depuis D-488

Lis `docs/ergonomie/CHARTE.md`. Une feuille de style neuve va dans `@layer ecrans { … }` ; tailles et graisses par les jetons `--size-*` et `--weight-*` ; dates par `src/renderer/components/dates.ts` ; pas de caractère à la place d'une icône (`<Sign kind=…/>`).

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement. Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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

