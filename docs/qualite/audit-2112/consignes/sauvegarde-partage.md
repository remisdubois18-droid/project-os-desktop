# Consigne de chantier — Une sauvegarde vers un partage ne bloque plus l'application

Dernier reste de `partage-coupe` (demande 223, « Limites ») et de D-490. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `sauvegarde-partage`
- Branche : celle que ta session impose, partie de la tête de la demande 225 (`claude/project-thread-tfd6k0`), ou de `main` dès que la 225 y est
- Modèle et effort : Opus 5.6, effort élevé (sauvegardes : une perte ne se rattrape pas)
- But : serveur coupé ou figé pendant une sauvegarde, un contrôle ou une restauration, l'application répond toujours en moins d'une seconde pour le reste, dit juste ce qui se passe, et la sauvegarde précédente est intacte.

## Ce qui est mesuré

- Vrai partage Windows, 23/12 (passage 51243724638) : sauvegarde de l'ensemble créée en 2,3 s et relue en 0,7 s, projet rangé dans son dossier. Conforme.
- Même essai sur un partage monté sous Linux : refusé en 5 s, « database is locked ». Cause : `createSteps` (`src/backend/modules/backup/archive.ts`) place son dossier de travail **à côté de la destination**, donc sur le partage, puis y écrit et y rouvre l'instantané de la base. La règle 11 de `docs/conception/DOSSIER_RESEAU_ESSAIS.md` l'interdit : jamais une base SQLite ouverte sur un partage.
- Coupure muette avant la sauvegarde : l'essai a répondu « ce chemin n'a pas été choisi » au bout de 5 s. C'est la racine permise des essais qui n'est plus reconnue quand le serveur se tait, pas le parcours d'une vraie personne. Ce que voit une vraie personne n'est donc pas mesuré.
- Coupure muette **pendant** la sauvegarde : jamais mesurée depuis que le reste passe par le programme à part. L'accès est direct, donc toute la partie locale peut attendre.

Vérifie chaque point dans le code avant de t'en servir.

## Étape 1 : le choix, une page, avant le code

Écris-la dans `docs/conception/` (ou complète `DOSSIER_PARTAGE_ACCES.md`), envoie-la à la coordination, et continue par ce qui n'en dépend pas : l'instantané de la base sur le disque du poste, et un essai qui reproduit le blocage. Elle répond à ces questions :

1. **Où l'archive se prépare.** Au moins deux voies : archive entière finie sur le poste, puis posée par le programme à part (place prise deux fois) ; ou blocs envoyés au programme à part, qui écrit sur le partage au fur et à mesure (rien de plus sur le poste que l'instantané). Mesure les deux sur 160 Mo et sur 2 Go au moins : durée, place, mémoire.
2. **Disque du poste trop plein** pour l'instantané ou l'archive : refus clair avant de commencer, avec la place qu'il faut.
3. **Ce qui reste sur le poste après un arrêt brutal** : où, protégé comment, retiré quand. Rien en clair qui ne le serait pas aujourd'hui.
4. **La lecture** : contrôler, restaurer, « Fichiers à vérifier » et relire un dossier exporté, depuis un partage.
5. **Une longue copie et un contrôle « joignable »** ne se gênent pas : un seul programme par emplacement les met en file aujourd'hui.

## Étape 2 : la mise en œuvre

1. `backup.create`, sauvegarde programmée, copie d'avant mise à jour et d'avant effacement quand la destination est un partage ; `backup.inspect`, `backup.restore`, `backup.exportProjectDossier`, `backup.verifyProjectDossier`, `backup.replaceDamagedFile` ; rotation des anciennes copies ; dossier des documents lu par une sauvegarde.
2. Une sauvegarde n'apparaît sous son nom qu'entière et relue. Coupée, elle ne laisse rien sous ce nom ; son reste est retiré au retour du partage, et lui seul (règle 10).
3. La rotation ne retire jamais une ancienne copie quand le partage a coupé pendant la nouvelle, ni la dernière copie d'un projet (D-497).
4. Arrêt demandé par la personne, fermeture de l'application et verrouillage pendant une sauvegarde vers un serveur muet : moins d'une seconde pour répondre, puis la fermeture suit la règle déjà écrite.
5. Destination sur le disque du poste : ni plus lente, ni différente. C'est le cas courant.
6. Les lignes de `WAYS` (`src/backend/process/chosen-files.ts`) et de `scripts/check-boundaries.mjs` qui ne servent plus sont retirées.

Ne change pas le format de l'archive. Les connecteurs, l'import d'un dossier et le modèle d'IA locale restent directs : dis en trois lignes ce que chacun demanderait, sans le construire.

## Essais attendus

- Serveur muet simulé (`tests/` de `partage-coupe`, aide « serveur muet ») à chaque étape d'une sauvegarde, d'un contrôle et d'une restauration : un autre écran répond en moins d'une seconde, le message est juste, la copie précédente s'ouvre.
- Aucun `-wal`, `-journal` ni base sur le partage pendant une sauvegarde.
- Une sauvegarde de la version livrée 0.9.1 se restaure ; une sauvegarde neuve est identique, à la date près, à celle faite avant ce chantier.
- Dix sauvegardes programmées de suite, la quatrième et la septième coupées : le compte des copies gardées est juste.
- Vrai partage : complète `tests/reseau/application.test.ts` (coupure muette pendant la sauvegarde, avec un chemin choisi comme le ferait une personne), puis un seul passage de « Essai dossier partagé », avant de rendre.
- Un parcours dans l'application assemblée : sauvegarde vers un dossier muet, travail ailleurs, retour, sauvegarde réussie.

## Fichiers

Attribués à ce chantier :

- src/backend/modules/backup/, src/backend/process/chosen-files.ts, src/backend/shared/ (gestes en plus, sans changer ceux qui existent)
- tests/reseau/application.test.ts, docs/conception/DOSSIER_PARTAGE_ACCES.md, docs/conception/DOSSIER_RESEAU_ESSAIS.md, docs/guide/, docs/guide/NOUVEAUTES.md

Partagés avec un chantier ouvert :

- `magasin-chiffre` (demande 224) change `backup/archive.ts`, `damaged-files.ts`, `export.ts`, `last-copies.ts`, `project-dossier.ts` et `shared/documents-copy.ts` ; elle est relue et acceptée. **Intègre sa branche avant de toucher à ces fichiers**, puis `main` dès qu'elle y est.
- `cle-des-projets` (demande 218) : src/backend/modules/projectcopy/ et les clés, à ne pas modifier.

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

