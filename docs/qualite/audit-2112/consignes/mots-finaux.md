# Consigne de chantier — Les nouveaux mots : « Espace de travail » et « volets »

Seconde demande de `mots-messages` (audit du 21/12/2026, D-485). Dernier chantier avant l'essai avec le propriétaire : à lancer **seulement quand la coordination le dit**, une fois `partage-coupe`, `sauvegarde-ensemble`, `etat-depose` B, `magasin-chiffre` et `reprise-projet` dans `main`. Il touche presque tous les fichiers : rien d'autre ne doit être ouvert en même temps.

- Code du chantier : `mots-finaux`
- Modèle et effort : Opus 5.6, effort moyen. Niveau 2 : textes de presque tous les écrans et de beaucoup d'essais, sans changement de données.
- But : que la personne ne confonde plus trois choses : le dossier de l'application, les parties du menu d'un projet, et le dossier où est rangé un projet.

## Les mots (choix du propriétaire, 21 et 22/12/2026)

| Chose | Mot unique, à l'écran, dans l'aide, le guide et les documents produits | Mots qui disparaissent |
|---|---|---|
| Dossier de l'application (base, réglages, tout le contenu) | « Espace de travail », toujours en entier | « l'espace », « votre espace », « cet espace », « espace protégé » |
| Une des huit parties du menu d'un projet (Tableau de bord, Tâches, Planning…) | « volet » | « espace », « rubrique du projet » |
| Dossier où sont rangés les documents d'un projet | « Dossier du projet » (carte de la Fiche projet, D-485) | tout autre usage de ce mot |
| Archive à lire d'un projet (D-302) | « Exporter une archive du projet (à lire) » ; « archive du projet » ensuite | « Exporter le dossier du projet », titre « Dossier du projet « … » » dans la page produite, deux cartes du même nom dans la Fiche projet |

« Espace » reste juste dans : espace insécable, espace libre sur le disque, espaces SharePoint ou Teams d'un service extérieur.

## Ordre de travail

1. **Relever avant de changer.** Au 22/12, environ 890 lignes de `src/` et 290 lignes du guide portent l'ancien mot. Classe-les : texte lu par la personne (à changer), commentaire de code (à laisser), nom interne, clé enregistrée, nom de fichier ou de format (**ne jamais changer**). Mets ce relevé dans la demande.
2. **Un premier lot court, puis stop :** les huit parties du menu et l'export d'archive. Contrôle les écrans, la recherche de l'aide et les raccourcis.
3. **Le mot « Espace de travail »** par famille d'écrans : accueil et ouverture, verrouillage et clé de secours, sauvegarde, Paramètres, puis le reste, les messages d'erreur et les notifications.
4. **Le Journal.** Les libellés d'actions affichés changent, les lignes déjà enregistrées non. Vérifie qu'une ancienne ligne se lit encore correctement et que la chaîne du Journal (D-397) n'est pas touchée.
5. **Essai qui garde la règle** : complète le lexique et l'essai existants (`c2-vocabulaire`, `m1-mots-ecrans`, `vocabulaire-poste-seul`) pour refuser les anciens mots dans un texte affiché, avec une courte liste d'exceptions justifiées. Montre qu'il rougit quand on remet un ancien mot.
6. **Guide, page RGPD, fiches du service informatique** : mots nouveaux, un paragraphe « Où sont mes données ? » avec les trois lieux (Espace de travail, Dossier du projet, sauvegardes), ce qui se lit sans Project OS et ce qui ne s'ouvre qu'avec lui. Les captures touchées sont listées dans la demande ; refais celles que l'outil du dépôt sait refaire.

## Pièges connus

- Une phrase d'écran tient en 25 mots au plus et ne porte pas de mot banni (essais existants). « Espace de travail » allonge : raccourcis la phrase plutôt que le mot.
- Les parcours `tests/e2e/` cherchent beaucoup de boutons par leur texte : change l'aide commune quand il y en a une, jamais avec une recherche plus large qui accepterait les deux mots.
- `docs/guide/NOUVEAUTES.md` : les anciennes entrées restent telles quelles ; une entrée nouvelle dit les mots nouveaux. Pas de gras ni d'accents graves dans une ligne.
- Vérifie la largeur des boutons et du menu à 1280 et à 1024 px, thème clair et sombre.
- Textes déjà traités par `partage-coupe`, `sauvegarde-ensemble`, `etat-depose` et `reprise-projet` : ils emploient déjà « Espace de travail ». Ne les réécris pas.

## Vérification

- Contrôles du dépôt, `tests/unit` et `tests/unit-web` entiers une fois à la fin (la suite d'intégration tourne sur GitHub).
- Parcours complet « Parcours d'écran » lancé une fois sur ta branche avant de rendre : ce chantier peut rougir n'importe quel parcours.
- Une passe à l'œil sur l'application assemblée : accueil, menu d'un projet, Fiche projet, sauvegarde, Paramètres, verrouillage. Captures dans la demande.

## À accorder en reprenant `main` une dernière fois (ajouté le 23/12)

Cette demande entre la dernière. Ses textes ont été écrits avant ces chantiers : relis-les sur le contenu assemblé.

- « Où sont mes données ? » (`docs/guide/02-espace-sauvegarde.md`), `docs/exploitation/DEPLACER.md` et `GUIDE_DSI.md` disent que les modèles, les pièces jointes et les fichiers importés de l'Espace de travail se lisent sans Project OS. Depuis `magasin-chiffre` (demandes 213 et 224), les originaux des pièces jointes, les anciennes versions et les modèles y sont **chiffrés** ; le son et les fichiers importés le seront avec sa dernière demande. Vérifie chaque ligne du tableau dans l'application, pas dans les textes. La règle du propriétaire (D-485) ne change pas : dans le dossier d'un projet, toute la documentation se lit sans Project OS.
- `lectures-en-echec` (222) ajoute un encart commun et « Réessayer » à beaucoup d'écrans.
- `cle-des-projets` (218) change les écrans du mot de passe, de la feuille de secours et de la copie d'un projet.
- `sauvegarde-partage` change des messages de la sauvegarde.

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

