# Consigne de chantier — Un dossier par projet : la copie à jour, chiffrée, déposée dans le dossier

Tranches 4 et 5 de l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` (parties 4.2, 4.5, 4.7 et 6), après les réponses du propriétaire (D-485) ; règle aussi la seconde moitié du constat FDP-01. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `etat-depose`
- Branche : `claude/etat-depose` (ou celle que ta session impose), partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé (format de sécurité difficile à changer, risque de croire un dépôt fait alors qu'il a échoué)
- But : dans le dossier de chaque projet, une copie complète et à jour du projet, que seule la personne peut ouvrir, et un écran qui dit vrai sur la date de cette copie.

## Ce qui est décidé, ce qui ne l'est pas

- Décidé (D-485) : la base reste dans l'Espace de travail ; la copie complète est chiffrée ; un seul mot de passe au quotidien, plus un par projet partagé ; la clé de secours ouvre aussi un dossier de projet seul ; le son, les transcriptions, les notes privées, les temps passés, les affectations et les taux ne vont **jamais** dans le dossier, même chiffrés.
- Dans ce lot : la clé du projet, ses enveloppes, le format, le dépôt, la marque « tenu par ».
- Pas dans ce lot : reprendre un projet depuis son dossier, le mot de passe propre à un projet et son écran, « Changer la clé du projet » (`reprise-projet`) ; les anciennes versions chiffrées (`magasin-chiffre`) ; la sauvegarde (`sauvegarde-ensemble`). Mais le format que tu écris doit leur servir **sans être changé** : prévois l'enveloppe « mot de passe » et le renouvellement dans le format, avec un essai de lecture.

Deux demandes, dans cet ordre. La seconde ne part qu'après la relecture de la première par la coordination.

### Demande A : la clé, les enveloppes, le format (aucun effet à l'écran)

1. **Une clé par projet**, tirée au hasard. Rangée dans `.project-os/` sous forme d'enveloppes : celle de l'Espace de travail (fermée par une « clé des projets » tirée une fois et gardée **dans la base chiffrée**), celle de la clé de secours quand elle existe (`sealRecoveryEnvelope`, contexte propre à ce format et à ce dossier), celle d'un mot de passe de projet (format prévu, écran plus tard).
2. **Une clé dérivée par fichier**, à partir d'un sel neuf : jamais la clé du projet employée telle quelle pour deux fichiers. Chaque enveloppe et chaque fichier sont liés à ce qu'ils ferment (format, dossier, projet, identifiant de clé), pour ne pas pouvoir être déplacés d'un projet à l'autre.
3. **La base est la référence.** L'Espace de travail garde une copie des enveloppes et l'empreinte de ce qu'il a posé. Une enveloppe remplacée ou ajoutée par quelqu'un qui écrit dans le dossier est refusée et dite, jamais suivie. Une enveloppe effacée se réécrit.
4. **La copie déposée** : ce que porte le fichier d'échange (`docs/formats/POSPROJET.md`), signé comme lui par le poste, puis chiffré. Réutilise la fabrication et la lecture existantes ; n'écris pas un second format de contenu. Les bornes de 64 Mio et de 250 000 lignes sont faites pour un fichier reçu d'autrui : dis ce que tu fais d'un projet plus gros, sans jamais tronquer.
5. **En clair dans le dossier** : rien de plus que ce que la fiche d'identité dit déjà. L'en-tête du fichier chiffré ne porte ni nom de personne, ni titre, ni compte.
6. **Les gestes qui touchent la clé** : créer, refaire ou retirer la clé de secours met à jour l'enveloppe de chaque dossier ; un dossier absent est mis en attente et nommé. Changer le mot de passe de l'Espace de travail ou renouveler la clé de sa base ne touche pas les dossiers. Une copie de l'Espace de travail restaurée « comme copie » ne dépose rien (partie 4.6).
7. **Vos propres postes** : l'Espace de travail garde l'empreinte de ses propres signatures, pour ne pas voir ses copies comme celles d'un inconnu sur un PC neuf.
8. Document de format dans `docs/formats/`, dans l'esprit de `WORKSPACE_KEY.md` : ce que chaque lecteur du dossier voit, ce que chaque clé ouvre, ce qui reste fragile (partie 4.7).

### Demande B : le dépôt automatique et l'écran

1. **Quand** : à la fermeture du projet ou de l'application, après un temps sans saisie, avant le verrouillage tant que les clés sont en mémoire, et par un bouton « Mettre à jour la copie maintenant ». Propose les durées et dis pourquoi. Rien n'est déposé quand rien n'a changé (dernier événement déjà déposé).
2. **Jamais bloquant.** Fermer l'application, verrouiller ou changer d'écran n'attend pas un partage absent : durée bornée, puis « en attente », repris à l'ouverture suivante. Sers-toi de l'accès borné de `projectfolder/access.ts` et des mesures de `essai-dossier-partage` (un appel direct au disque a figé la partie locale de 10 secondes à plus de 4 minutes pendant une coupure).
3. **Sûr.** Écrit à côté sous un nom provisoire, publié d'un seul geste, **relu et déchiffré** avant d'être annoncé. Un nom de fichier par poste. Comparaison avec ce que le dossier contient avant d'écrire. Trois copies gardées ; une copie n'est retirée que si la nouvelle en est la suite, et seulement si l'application l'a posée.
4. **Deux suites différentes** restent côte à côte et l'écran le dit ; aucune fusion, aucun retrait (D-61). Une copie plus ancienne remise dans le dossier, ou un dossier remplacé, est signalé.
5. **« Tenu par »** : une marque qui nomme le compte, jamais l'ordinateur (D-471). C'est un avis, pas une protection : dis-le dans le code et le guide. Elle est en clair : à écrire dans la page RGPD.
6. **À l'écran**, dans la carte « Dossier du projet » de la Fiche projet : « Copie du projet à jour, faite le… », « En attente : dossier injoignable », « En attente : signature du poste indisponible », « Deux copies différentes ». L'heure affichée est celle d'une copie **relue**. Une alerte seulement quand la copie a du retard depuis plusieurs jours ; propose le nombre de jours.
7. **Ancien dépôt** (`projets-partages`, dans le dossier des documents partagé) : gardé pour « Prêter », « Donner » et « Rendre ». Dis ce que deviennent les fichiers déjà là ; n'en efface aucun sans demander. S'il y a un choix à faire faire au propriétaire, pose-le.
8. **Effacement définitif d'un projet** (D-326, D-379) et « Reprendre dans l'Espace de travail » : les copies déposées, les enveloppes et la marque partent avec le reste, par la mécanique de retrait existante (`removal.ts`), y compris en attente si le dossier est absent.
9. **Dossier synchronisé** (OneDrive) : une copie en double créée par la synchronisation n'est ni lue comme une copie de l'application, ni effacée.

## Essais attendus

- Aller et retour : déposer, puis ouvrir la copie avec chacune des enveloppes (Espace de travail, clé de secours, mot de passe de projet) et comparer toutes les lignes.
- Refusés, sans perte : fichier abîmé, enveloppe venue d'un autre projet, enveloppe remplacée, partie publique de la clé de secours remplacée, copie d'un autre dossier, format plus récent.
- Coupures : disque plein, dossier retiré au milieu, application arrêtée entre l'écriture et la publication ; à chaque fois, la copie précédente reste lisible et l'écran ne dit pas « à jour ».
- Deux postes simulés qui déposent en même temps : aucune copie perdue.
- Contenu : une recherche dans la copie déchiffrée ne trouve ni son, ni transcription, ni note privée, ni temps passé, ni affectation, ni taux. Une recherche dans le fichier chiffré et dans la marque ne trouve ni titre, ni nom de participant.
- Rapidité : durée du dépôt sur le projet d'essai de 5 000 éléments, et durée ajoutée à la fermeture de l'application, dossier joignable puis absent.
- Un parcours à l'écran dans l'application assemblée : travailler, fermer, rouvrir, dossier absent, dossier revenu.

## Fichiers

Attribués à ce chantier :

- un module neuf pour la clé du projet et la copie déposée (contrat dans src/core/contracts/, partie locale dans src/backend/modules/)
- src/backend/modules/projectfolder/ : seulement ce qui raccorde la copie (retrait, état, reprise) ; src/renderer/features/projectfolder/
- src/backend/modules/projectfile/ : seulement ouvrir les fonctions de fabrication, de lecture et de signature à ce module
- src/backend/workspace/recovery-file.ts et key-renewal.ts : seulement l'appel qui met à jour les enveloppes des dossiers
- docs/formats/, docs/exploitation/RGPD.md, docs/guide/, docs/guide/NOUVEAUTES.md

À ne pas modifier (autre chantier ouvert ou à venir) :

- src/backend/modules/documents/, cardfiles/, meetings/ (`dossiers-projet-1`, demande C) : signale un croisement au lieu de le régler
- src/backend/modules/backup/ (`sauvegarde-ensemble`)
- src/backend/workspace/lock.ts, src/backend/workspace/recovery-key.ts (format figé par D-489)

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

