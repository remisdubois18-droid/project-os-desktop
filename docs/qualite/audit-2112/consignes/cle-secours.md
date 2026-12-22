# Consigne de chantier — Un dossier par projet : la clé de secours à imprimer

Tranche 8 de l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` (partie 4.3), après la réponse du propriétaire (D-485, question 4 A) ; règle aussi le constat FDP-11 de l'audit. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `cle-secours`
- Branche : `claude/cle-secours` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé (accès aux données, format de sécurité difficile à changer)
- But : une personne qui a oublié le mot de passe de son Espace de travail le rouvre avec une feuille imprimée, sans que cette feuille affaiblisse quoi que ce soit d'autre.

## Ce qui est décidé, ce qui ne l'est pas

- Décidé (D-485) : une clé de secours à imprimer, proposée à la création de l'Espace de travail ; elle ouvre l'Espace de travail, puis, quand ils existeront, les états chiffrés de chaque dossier de projet.
- Écarté par le même choix : un dépôt auprès du service informatique (option B). Ne le prépare pas.
- Pas dans ce lot : les dossiers de projet et les sauvegardes. Mais le module qui ferme et ouvre une enveloppe doit leur servir tel quel (chantiers `etat-depose` et `sauvegarde-ensemble`).
- À poser au propriétaire si tu penses qu'il le faut, sans l'attendre : la feuille doit-elle aussi ouvrir une copie de sécurité dont le mot de passe est perdu ?

## Ce qu'il faut construire

1. **La feuille.** Une suite de mots français, tirée au hasard par l'application, au moins 128 bits, avec un contrôle qui repère un mot mal recopié. Vérifie la licence et l'origine de la liste de mots. Sur la feuille : les mots, le nom de l'Espace de travail, la date, un repère court qui dit de quelle feuille il s'agit, et comment s'en servir. Rien d'autre.
2. **Jamais gardée.** L'application ne garde ni les mots ni ce qui permet de les retrouver : ni base, ni journal, ni journal technique, ni fichier provisoire, ni copie de secours d'une saisie, ni presse-papiers sans les marques de SAP-13. Montrés une seule fois. Un verrouillage de l'Espace de travail pendant l'affichage les efface de l'écran (`useLockGuard`).
3. **Avant de la croire faite**, la personne recopie deux ou trois mots demandés au hasard ou confirme l'impression ; dis ce que tu retiens et pourquoi. L'impression passe par ce que l'application sait déjà faire, sans fichier posé sur le disque par elle. Si la personne choisit d'en faire un PDF, l'écran dit que ce fichier ouvre tout.
4. **Une paire.** Les mots donnent la partie secrète ; l'application garde la partie publique, qui sert seulement à fermer des enveloppes. Primitives de `node:crypto`, sans composant de plus ; une clé neuve par enveloppe ; l'enveloppe est liée à ce qu'elle ferme (format, Espace de travail, identifiant de clé), pour ne pas pouvoir être déplacée d'un fichier à un autre.
5. **La partie publique est contrôlée.** Qui peut écrire dans le dossier de l'Espace de travail pourrait remplacer la partie publique par la sienne : au prochain changement de mot de passe, l'application lui fermerait une enveloppe. La référence est donc gardée **dans la base chiffrée** ; une différence est refusée et dite, jamais suivie. Un essai le prouve.
6. **Fichier de clé, version 2** (`docs/formats/WORKSPACE_KEY.md`), écrite seulement quand il y a une clé de secours ; sans elle, la version 1 reste écrite. La version 1 s'ouvre toujours. Une application plus ancienne refuse la version 2 sans rien modifier : à vérifier et à dire dans le guide.
7. **Tous les gestes qui touchent la clé** gardent la clé de secours valable sans réimprimer : changer le mot de passe, renouveler la clé, « Se souvenir », restaurer, réparer le fichier de clé depuis sa copie (D-385), reprendre un renouvellement interrompu. Après la demande 184 : rien n'est écrit sur un poste dont l'espace a été repris (`session.requireLockOwned()`), avant l'écriture et après un calcul long.
8. **Rouvrir.** « Mot de passe oublié ? » propose « J'ai ma clé de secours ». Les mots sont acceptés sans tenir compte des accents, des majuscules ni des espaces en trop ; un mot inconnu est signalé à sa place. Contrôle **avant** de toucher au verrou (V-22), délai après des essais manqués comme pour le mot de passe. Une fois ouvert, un nouveau mot de passe est demandé tout de suite ; rien n'est changé si la personne renonce. Le Journal dit que la clé de secours a servi, jamais les mots.
9. **Espace de travail déjà créé** : la clé de secours se crée depuis le « Coffre des secrets » (réglage du chiffrement), mot de passe exigé. À la création d'un Espace de travail : proposée en une phrase, avec « Plus tard » ; jamais imposée.
10. **La refaire ou la retirer**, mot de passe exigé. L'écran dit vrai : les anciennes copies du fichier de clé et les anciennes sauvegardes s'ouvrent encore avec l'ancienne feuille, tant que la clé des données n'est pas renouvelée ; il propose ce renouvellement.
11. **Ce que la personne doit comprendre**, en trois phrases au plus : cette feuille ouvre tout, rangez-la comme une clé de coffre ; elle ne remplace pas une sauvegarde ; personne ne peut la retrouver pour vous. Accorde les textes qui disent aujourd'hui que rien ne permet de récupérer un mot de passe perdu (`PASSWORD_FORGOTTEN_TEXT`, aide, guide, création).

## Essais attendus

- Aller et retour sur un vrai Espace de travail : créer, imprimer (contenu contrôlé en mémoire), oublier, rouvrir, nouveau mot de passe, données intactes ; rejoué après un changement de mot de passe, un renouvellement de clé, une restauration.
- Un Espace de travail de la 0.9.0 s'ouvre, reçoit une clé de secours, se rouvre avec elle.
- Mots faux, mots d'un autre Espace de travail, enveloppe déplacée d'un fichier à l'autre, partie publique remplacée, fichier de clé abîmé, coupure au milieu de l'écriture : refusés, sans perte ni verrou pris.
- Recherche des mots dans tous les fichiers du poste et de l'Espace de travail après le parcours : absents.
- Un parcours à l'écran dans l'application assemblée, clavier et texte très grand compris.

## Fichiers

Attribués à ce chantier :

- un module neuf pour l'enveloppe de secours (partie locale), sans dépendance à l'écran
- src/backend/workspace/keys.ts, src/backend/workspace/key-renewal.ts, la partie « mot de passe et clé » de src/backend/app/backend-app.ts, src/backend/workspace/manager.ts seulement pour l'ouverture par la clé de secours
- src/core/contracts/api/core.ts et src/backend/modules/core/handlers.ts : seulement les méthodes neuves
- src/renderer/features/vault/EncryptionPanel.tsx, et dans src/renderer/shell/ la création, l'ouverture et « Mot de passe oublié ? »
- docs/formats/WORKSPACE_KEY.md, docs/exploitation/RGPD.md, docs/guide/, docs/guide/NOUVEAUTES.md, src/core/ui/how-to.ts (la fiche « J'ai oublié le mot de passe »)

À ne pas modifier (autre chantier ouvert) :

- src/backend/modules/projectfolder/, src/backend/modules/documents/, src/backend/modules/cardfiles/ (`dossiers-projet-1`)
- src/backend/modules/backup/, src/renderer/features/locking/ (`corrections-donnees`)
- les feuilles de style (Apparence) ; src/renderer/features/projects/ItemEditor.tsx (`qualite-code-2`)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins la fusion de la demande 182). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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
