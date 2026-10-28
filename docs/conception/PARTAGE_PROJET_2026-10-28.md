# Partage de projet entre chefs de projet — conception (F0, 2026-10-28)

**Conception seule, lecture seule. Aucune commande de test, de build ni de contrôle de code n'a été lancée pour l'écrire.**
Tête lue : `0a354ad8c754b6b9e50f450f11ccc5dcdf01c1b1` (branche `claude/conc-partage-projet`, créée à partir de `claude/scr-integration`, qui est à ce même SHA ; le dernier commit n'ajoute que de la documentation par rapport à `895e2509`, la tête où la fiche a été rédigée). Date : 2026-10-28.

**Conventions** : **[confirmé]** décision ou parole du propriétaire · **[lu]** constat relu à la tête citée, avec `fichier:ligne` relu aujourd'hui · **[déduit]** conclusion tirée de lectures · **[proposé]** proposition de ce document, à valider · **[ouvert]** point non tranché ou non établi · **[H]** estimation heuristique (dollars de session, non calibrée). **Résultat vérifié par exécution : aucun.** Rien n'a été essayé avec un vrai dossier réseau, deux vrais PC, Windows, un antivirus ou un vrai fichier Word ou PowerPoint.

---

## En bref (pour le propriétaire)

- **Votre besoin** [confirmé, D-59] : partager des projets entre chefs de projet et les synchroniser, pour reprendre un projet à jour ou remplacer quelqu'un un temps. **Fait nouveau** [confirmé] : vous avez un dossier réseau commun ; aucun PC ni serveur allumé en permanence n'est garanti.
- **Ce que je propose** [proposé] : ne pas faire « se synchroniser » les PC en continu, mais **passer le relais**. Le chef de projet qui part clique « Donner le projet » ; ProjectOS dépose **un paquet de ce seul projet** dans le dossier réseau, au nom de la personne qui le reçoit. Elle clique « Reprendre » et travaille sur sa propre copie, complète, sur son PC. À la fin, « Rendre le projet » fait le chemin inverse, et la personne revenue voit **ce qui a changé pendant son absence**. Le dossier réseau ne sert que de boîte aux lettres : si il disparaît, chacun garde sa copie.
- **Ce que ça couvre** : (a) congés avec retour à jour ; (b) reprise définitive, y compris quand Paul est injoignable (à condition qu'il ait déposé une copie récente). Une personne seule n'a **aucun écran ni mot nouveau** tant qu'elle ne partage rien ; pour partager, 3 gestes (choisir le dossier, confirmer son nom, donner un projet), sans compte, sans code, sans serveur.
- **Ce que ça ne couvre pas** : (c) deux chefs de projet qui **écrivent en même temps** sur le même projet. C'est faisable plus tard (tranche 4, fusion à trois états), mais c'est la partie coûteuse et risquée ; je recommande d'attendre qu'un usage réel la réclame.
- **Pourquoi pas la synchronisation en continu par le dossier** : sans « point » (le programme qui fixe l'ordre, les droits et les numéros de référence), il faudrait réécrire cette autorité dans le dossier ; coût élevé [H : 45 à 90 $], garanties plus faibles, et un dossier réseau a des comportements qu'on ne peut pas essayer ici (verrous, cache, antivirus).
- **Coût** [H] : tranches 1 à 3 ≈ **30 à 55 $**, tranche 4 (fusion, facultative) ≈ 15 à 30 $, plus la preuve réelle sur Windows (chantier G, 2 à 8 $). Ce qui ferait exploser : fusion demandée d'emblée, gel strict du projet prêté, projets très volumineux, comportements réels du partage réseau.
- **Ce qui reste gelé** : invitations, clé de récupération, reverrouillage ne sont **pas nécessaires** à cette voie (pas de compte). D-58 (1) et (3) n'est pas touché.
- **À décider** (§7, dix décisions) : la plus importante est la 1 — **ProjectOS dépose et lit des paquets dans le dossier réseau**. Vous aviez refusé que ProjectOS « synchronise lui-même les fichiers » (RC-18) : un paquet n'est pas une synchronisation continue, mais c'est à vous de dire si la nuance vous convient.
- **Prérequis de sécurité** : `SEC-REPLAY-IDENTIFIANTS` doit être terminé avant tout échange réel entre PC (un paquet reçu est une entrée hostile).
- **Limites** : rien de ceci n'est essayé sur de vrais PC ; voir « Limites ».

---

## 0. Départ, recherche dans les branches

- [lu] `git fetch --all --prune` fait ; 305 branches distantes (212 `claude/*`, 81 `devin/*`, 4 `codex/*`, 6 `reprise/*`, 1 `main`, 1 autre). `git rev-parse HEAD` = `0a354ad8…`, identique à `origin/claude/scr-integration`.
- [lu] **Recherche de traces** : `git log --remotes --all -S<mot> -- src docs`, nombre de commits touchant le mot : `importProject` 1 ; `posprojet` 1 ; `projects.duplicate` 1 ; `handover` 1 ; `paquet de projet` 1 ; `intérim` 1 ; `boîte aux lettres` 1 ; `dossier d'échange` 1 ; `projectPackage` 0 ; `exportProject` 38 ; `remplacement` 224 (mot trop courant). Les commits « 1 » sont, d'après leur faible nombre, probablement des documents de cadrage ou la fiche F0 elle-même : **je n'ai ouvert aucun d'eux** [ouvert]. `exportProject` ne rend que l'export XML d'un planning (constat de la fiche, non rouvert). **Conclusion honnête** : aucune implémentation d'export, d'import, de duplication de projet ni de transport par dossier trouvée par ces mots ; recherche limitée à ces mots (CLAUDE.md, CTRL-5, P-8 : à refaire avec d'autres mots avant la fiche F1).
- [lu] Le registre (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`) n'a aucune ligne « partage de projet entre postes sans point » ; la ligne `F0-CONC-PARTAGE` (l. 228) attribue seulement la conception.

---

## 1. Scénarios en langage simple

**Définition de « à jour »** [proposé] : la copie de la personne qui reçoit contient **tout ce que l'autre avait enregistré dans le projet à l'instant où elle a cliqué « Donner »** (éléments, réunions, décisions, historique, liste des documents avec leur empreinte), **ou rien du tout** : le paquet est vérifié en entier avant d'être appliqué. Garantie : paquet complet et non altéré (empreintes), jamais appliqué à moitié. **Pas de temps réel** : ce que l'autre écrit après son clic n'est pas inclus ; l'écran dit toujours « copie du 12/11 à 17 h 42 ».

### (a) « Je pars en congés, je donne mon projet à Marie pour deux semaines et je le retrouve à jour à mon retour »

| Qui | Écran (propositions de texte) | Résultat |
|---|---|---|
| Paul | Projet → « Donner le projet… » → choisir « Marie » dans la liste des personnes inscrites au dossier → dates « Jusqu'au 14/11 » → « Donner » | Un paquet est déposé dans la boîte de Marie. Chez Paul, le projet est marqué « Chez Marie jusqu'au 14/11 ». |
| Marie | Accueil : bandeau « Paul vous donne le projet « Déménagement » jusqu'au 14/11. Voir le contenu · Reprendre · Pas maintenant » → « Reprendre » | Le projet apparaît chez Marie, avec son historique et ses documents, marqué « Prêté par Paul jusqu'au 14/11 ». |
| Marie | Elle travaille normalement. Quand elle a fini : « Rendre le projet à Paul » | Un paquet est déposé dans la boîte de Paul. |
| Paul (retour) | Bandeau « Marie vous rend le projet « Déménagement ». Pendant votre absence : 14 éléments modifiés, 3 créés, 2 décisions prises, 1 réunion. Voir le détail · Reprendre » | Paul retrouve le projet à jour, avec la liste de ce qui a changé. |

- **PC éteint ou hors ligne** : rien ne se perd. Le paquet attend dans le dossier ; la boîte est relue **à l'ouverture de l'application et à la demande** (pas de surveillance permanente). Marie voit le don dès qu'elle ouvre ProjectOS.
- **Dossier réseau injoignable** (VPN absent, lecteur déconnecté) : « Donner » et « Rendre » sont refusés avec un message clair (« Le dossier partagé n'est pas joignable. Rien n'a été envoyé. Vérifiez la connexion puis recommencez. ») ; le projet reste chez son propriétaire, sans changement. Même règle que « Dossier des documents » [lu : `src/backend/modules/documents/folder.ts:7-8` — écriture refusée, jamais repliée en local].
- **Marie rend avant la date** : « Rendre » est possible à tout moment. **La date passe sans retour** : rien ne change tout seul ; bandeaux chez les deux (« Le relais de Marie se terminait le 14/11 »), avec trois choix : prolonger, redemander le retour, ou reprendre la main (voir §4).

### (b) « Je reprends définitivement le projet de Paul »

- **Paul joignable** : même chemin que (a) avec « Donner définitivement » (pas de date). Chez Paul, le projet devient « Transmis à Marie le 12/11 », en lecture seule, conservé (jamais supprimé).
- **Paul injoignable** (parti, malade) : Marie ouvre « Projets déposés dans le dossier » et voit le **dernier paquet de Paul** (« copie du 05/11, par Paul »). « Reprendre ce projet » demande un **motif obligatoire** (« Paul absent longue durée »). Limite assumée : **Marie obtient l'état de la dernière copie déposée, pas celui du PC de Paul**. Si Paul n'a jamais déposé de copie, personne d'autre que son PC n'a les données (le dossier n'est pas une source de vérité, voir §3). D'où le bouton « Mettre à jour ma copie de secours dans le dossier » (§4) et un rappel facultatif.
- Si Paul revient plus tard : son PC voit que Marie a repris (« Marie a repris le projet le 12/11, motif : … ») ; il ne peut pas remettre ses anciennes données par-dessus sans le choisir en connaissance de cause (§6).

### (c) « Deux chefs de projet travaillent chacun sur leur PC sur le même projet »

**Non couvert par le plus petit usage** [proposé]. Ce qui existe en attendant : chacun peut déposer sa copie (« Publier mon avancement ») ; l'autre ne peut pas la fusionner. La tranche 4 (§5) ajoute une fusion à trois états avec arbitrage humain des écarts. Alternative lourde : l'option C (point), §3.

### Cas voisins

- **Mon PC est remplacé ou restauré (RC-7)** : la sauvegarde existante (`backup.create`) remet l'espace entier ; le projet est « comme au jour de la sauvegarde ». Si un relais a eu lieu entre-temps, le lien de relais restauré dit « Prêté à Marie » alors que Marie l'a déjà rendu : au prochain contrôle de la boîte, ProjectOS compare avec les paquets présents et affiche l'écart (« Ce projet a changé de main depuis votre sauvegarde ») sans rien écraser (cas §6, n° 4). « Mon compte depuis n'importe quel PC » (RC-7) n'est **pas** fourni par cette voie : il n'y a pas de compte ; on retrouve ses projets par la sauvegarde ou en se « redonnant » le projet à soi-même par le dossier [déduit].
- **Personne seule qui n'a jamais partagé** : aucun écran, aucun mot nouveau (A1 : « tant qu'elle ne partage rien »). Pour devenir partageuse : **3 gestes** : (1) « Choisir le dossier d'échange » (une fois) ; (2) confirmer son nom (« Vous apparaîtrez sous le nom : Paul ») ; (3) « Donner le projet ». Comparaison : le chemin équipe actuel demande comptes, code, jeton, adresse du point, empreinte de certificat, pare-feu [lu : guide `13-comptes-equipe.md`, inventaire détaillé l. 501-512 selon la fiche].
- **Documents Word, PowerPoint, réunions, pièces jointes** : voir §3 et §4. En résumé [proposé] : les données et la liste des documents voyagent dans le paquet ; les fichiers qui sont déjà dans le « Dossier des documents » partagé ne sont pas recopiés ; les autres fichiers du projet sont **joints au paquet** (plafond de taille à fixer, décision 8) ; les **enregistrements audio et transcriptions** restent sur le PC qui les a faits (données propres au poste, comme l'état initial du point : `docs/exploitation/POINT_SYNCHRONISATION.md` §2).

### Mots proposés pour les écrans (à rapprocher du glossaire d'A1 par ORCH ; aucun libellé existant touché)

« Donner le projet », « Reprendre », « Rendre le projet », « Relais » (= la durée pendant laquelle quelqu'un d'autre tient le projet), « Chez Marie jusqu'au… », « Prêté par Paul », « Pendant votre absence », « Dossier d'échange » (réglage), « Copie de secours », « Reprendre la main », « Prolonger le relais », « Transmis à Marie ». À éviter : synchroniser, paquet, point, nœud, jeton, empreinte, rejeu. (Le mot « paquet » reste interne à ce document ; à l'écran : « le projet ».)

---

## 2. Ce qui existe et ce qui manque (lecture)

Constats c1 à c14 de la fiche relus. Statuts : **présent** / **partiel** / **absent** / **non prouvé**. « Preuve » = ligne relue aujourd'hui.

| Fonction | Statut | Preuve [lu] | Prouvé comment | Manque pour les scénarios |
|---|---|---|---|---|
| Partage Lecture / Modification d'un projet | présent, **en équipe seulement** | `access/service.ts:4507` (`shareProject`), `:4410` (refus en mode individuel : « Le partage d'un projet demande un espace d'équipe »), contrat `core/contracts/api/access.ts:523` | essais (`tests/e2e/partage-projet.spec.ts` cité par l'inventaire) ; postes en processus ; jamais deux PC | rien pour une personne seule |
| Changement de propriétaire, jamais zéro propriétaire | présent, équipe seulement | `service.ts:4522` (`transferProjectOwner`), `:4392` (`assertOwnerRemains`) | idem | pas de durée |
| Projets sans propriétaire (administrateur) | présent | `service.ts:4478` (`ownerlessProjects`), écran `MembersPage.tsx:439` | idem | exige un administrateur |
| Durée / fin de partage / retour | **absent** | aucune échéance dans `access` hors invitation et clé (c2, non recontrôlé ligne à ligne : voir §1) | — | tout le remplacement temporaire |
| Point de synchronisation (autorité) | présent | interface `SyncAuthority` `sync-server/authority.ts:146`, `PointAuthority` `:261`, `push` `:723`, `pull` `:1389`, `refsOf` `:2808` ; poste : `pointRequest` `sync/service.ts:1426` (cité par la fiche ; l'appel `this.pointRequest` est à `:801`, `:1115`, `:1525`) | un vrai point en boucle locale, deux instances sur **une** machine (`tests/qualite/equipe-deux-instances.spec.ts`) | **jamais deux PC, jamais Windows** ; hôte « doit rester allumé » (`POINT_SYNCHRONISATION.md:101`) |
| Copie locale complète / état réduit | présent | `sync/service.ts:1525` (`/v1/snapshot?reduced=1`), `sync/reduced.ts:1-12`, portées `modules/core/index.ts:40-56` | `collaboration-l7-preuve.test.ts` | **aucune notion de « un projet seul »** pour l'échange (c3 confirmé : la portée « projet » filtre la lecture ; l'unité répliquée reste l'espace) |
| Journal d'opérations hors ligne | présent | états `src/core/sync/journal.ts:6-16` (`pending`, `applied`, `refused`, `local`, `interrupted`) | essais | utile seulement avec un point |
| Ordre des opérations | présent | `orderOperations` `core/sync/operations.ts:43`, horloge hybride `core/sync/hlc.ts:72`, dérive 5 min `:25` | essais | l'ordre est **déterministe** (horloge puis identifiant) mais le *rejeu* dépend de l'état : voir option A |
| Conflits (7 sortes + arbitrage) | présent | liste `core/sync/protocol.ts:179`, écran `renderer/features/sync/ConflictsSection.tsx`, détection au point `authority.ts:2701` (`ConcurrencyIndex`) | essais, deux instances | **la détection de conflit se fait au point** avec la base causale `baseSeq` (`protocol.ts:164`) : sans point, elle n'existe pas |
| Poste ancien / restauré | présent | `sync/service.ts:571,1988,3270` (raison `old-node`) | `reinscription-poste.spec.ts` (cité) | utile seulement avec un point |
| Concordance par empreintes de tables | présent | `sync/concordance.ts:37` (`replicatedFingerprints`) | essais | brique pour « mon projet a-t-il divergé ? » (par projet : à écrire) |
| Documents / modèles entre postes (DOC-1, DOC-2) | présent, **postes simulés** | chantiers DOC-1A, DOC-2 (registre l. 207, 225) | essais en processus ; jamais deux PC | passent par le point |
| « Dossier des documents » (précédent) | présent | `documents/folder.ts:1-14,27` ; guide `08-documents-modeles.md:125-138` | essais d'écran avec fenêtre simulée ; jamais un vrai lecteur réseau | UNC, casse, chemins longs : « non vérifiés » (`folder.ts:10-13`) |
| Espace sur dossier réseau | présent (signalé) | `workspace/network.ts:3-5`, bannière `NetworkShareNotice.tsx:13`, `workspace/manager.ts:84` ; « Écarté : partager le fichier SQLite » `COLLABORATION.md:57` | essai unitaire | **réservé à une personne à la fois** |
| Écriture de fichiers atomique | présent | `util/files.ts:354` (`writePrivateFileDurable`), `:305` (`publishWithoutReplace`, « fenêtre de concurrence » `:302`), verrou `workspace/lock.ts:1-7` | essais locaux | **rien essayé sur un vrai partage SMB** |
| Sauvegarde / restauration / export de **tout** l'espace | présent | `core/contracts/api/backup.ts:42` (`create`), `:55` (`restore`, option `copy`), `:83` (`exportData`) | essais | **pas d'export d'un seul projet** (c3 confirmé) |
| Réduire une copie à un périmètre | présent | `sync/reduced.ts:1-12` (copie restaurée jamais ouverte, lignes hors périmètre retirées) | essais | brique **réutilisable** pour « un projet seul » (déduit) |
| Historique du projet | présent | `history.list` `core/contracts/api/core.ts:357` (par projet ; `limit`, `beforeSeq`) ; table `events` `modules/core/migrations.ts:132` (`seq` local autoincrémenté, `id` unique) | essais | `seq` est **local** : une synthèse « pendant votre absence » doit se fonder sur les **identifiants** d'événements, pas sur `seq` |
| Responsable N+1, « lit tout l'espace » | présent, équipe | guide `13-comptes-equipe.md:209-224` | essais | **à ne pas casser** (aucun changement proposé) |
| Personnes désignées sur les éléments | présent, **nom libre** | `core/contracts/method.ts:49` (« v1 : nom libre ; deviendra une référence d'acteur avec UC-36 ») | — | bonne nouvelle pour l'échange entre espaces individuels (déduit) ; **à confirmer** : rôles de projet liés à un compte (S1/A6) |
| Modules `access`, `sync`, `hosting`, `sync-server`, `team-setup` | présents | registre l. 361, 384, 425, 454 | voir ci-dessus | `hosting` et `team-setup` : tout le parcours équipe est lourd (c7) |

**Corrections et réserves sur c1 à c14** : c1, c3, c4, c5, c9, c10, c11, c12, c13 confirmés aux lignes ci-dessus (les numéros de la fiche sont exacts à ±2 lignes sauf `pointRequest`, dont la définition n'est pas à `:1426` comme dit : j'ai relu ses appels à `:801`, `:1115`, `:1525`). c2 (« aucune durée ») : confirmé pour les attributions de projet ; **je n'ai pas relu tout le module `access`** (≈ 5 700 lignes) [ouvert]. c8 : confirmé par la fiche et par `docs/VERIFICATION_DEUX_PC.md` §b, non rejoué. c14 : voir §0.

**Ce qui ne se déduit pas de la lecture** [ouvert] : comportement réel de SQLite/fichiers sur SMB ; le fait que **toute** écriture d'un projet produise un événement d'historique (indispensable à l'option retenue : voir §3) ; le nombre de modules dont les tables « projet » sont déclarées (13 modules déclarent `tableScopes` : core, access, checklists, communications, connectors, documents, extensions, finance, imports, meetings, packs, portfolio, recordings ; `risks` n'y figure pas — à vérifier avant d'affirmer qu'un paquet est complet).

---

## 3. Le dossier réseau peut-il porter la synchronisation ?

### 3.1 Risques réels, un par un

| Risque | Ce qui peut arriver / ce que verrait la personne | Parade possible | Non prouvable ici |
|---|---|---|---|
| SQLite sur un partage | corruption, verrous perdus ; l'espace s'ouvre mal | **jamais** : le dossier ne contient que des fichiers de paquet, jamais la base [lu : `COLLABORATION.md:57`, `workspace/network.ts:3-5`] | comportement réel de SQLite sur SMB |
| Verrous de fichiers peu fiables (SMB, NAS, liens physiques) | deux dépôts simultanés du même nom | un fichier = un seul écrivain ; nom unique par dépôt (identifiant aléatoire) ; jamais d'ajout à un fichier existant ; `publishWithoutReplace` seulement avec la réserve `files.ts:302` | support des liens physiques sur le NAS du propriétaire |
| Fichier partiel visible d'un autre PC | l'autre PC lit un paquet à moitié écrit | écrire sous un nom temporaire (`.tmp`), renommer à la fin (`writePrivateFileDurable`), format dont l'index est écrit en dernier (comme l'archive de sauvegarde, manifeste + SHA-256 : `SEC-F_RESEAU_SYNC.md`, « archive manifeste+SHA-256+staging »), vérification longueur + empreinte à la lecture ; un paquet non vérifiable est **ignoré et signalé** | délai réel de visibilité |
| Visibilité différée (cache du client réseau) [H] | « Marie ne voit pas le don » pendant quelques secondes ou minutes | bouton « Actualiser », message « rien reçu pour l'instant » (jamais « rien n'existe ») ; aucune décision automatique fondée sur l'absence d'un fichier | durée réelle |
| PC éteints / hors ligne ; dossier injoignable | don impossible | refus clair, rien d'envoyé (§1) ; chaque PC garde sa copie complète | VPN, lecteur déconnecté réels |
| Antivirus | analyse, verrou transitoire, mise en quarantaine d'un paquet | nouvelle tentative bornée (délai court), message « le fichier est encore utilisé » ; paquet sans macro ni exécutable (données seulement) | tout comportement réel d'un antivirus |
| Latence, beaucoup de petits fichiers | liste lente | **un fichier par dépôt**, boîte par personne, pas de journal fait de milliers de petits fichiers | latence réelle |
| Deux écritures simultanées | écrasement | identifiant aléatoire dans le nom ; jamais de remplacement ; le plus récent n'est jamais « gagnant » automatiquement | fenêtre de concurrence `files.ts:302` |
| Horloges | dates fausses | aucune décision de droits ne dépend de l'horloge ; les dates (fin de relais, « copie du… ») sont **affichées**, jamais appliquées seules ; avertissement si l'écart avec l'horloge du fichier dépasse 5 min (même seuil que `hlc.ts:25`) [proposé] | horloges réelles |
| Versions différentes de l'application | un PC ne comprend pas le paquet d'un autre | numéro de version du format **dans** le paquet ; un paquet plus récent que l'application est refusé (« Mettez ProjectOS à jour pour ouvrir ce projet ») ; un format plus ancien est lisible ; règle R-ANCIEN de `DOC-2-MODELES.md:82` à reprendre | aucune négociation possible avec un dossier |
| Taille et croissance | dossier qui gonfle | **un paquet par dépôt, jamais cumulatif** ; purge **manuelle** par l'utilisateur (aucune suppression automatique ; pas de corbeille hors A4) ; plafond de taille avant dépôt | volumes réels |
| Suppression, renommage, copie à la main | un paquet disparaît ou est copié ailleurs | le paquet porte son propre contenu et ses identifiants ; renommer ne change rien ; supprimer fait disparaître la boîte aux lettres, **pas les copies locales** | habitudes réelles |
| Dossier restauré d'une ancienne sauvegarde | d'anciens paquets réapparaissent | numéro de génération + tête de l'historique dans le paquet : un paquet périmé est refusé ou proposé « comme copie » (§6, n° 5) | — |
| Noms et chemins Windows | UNC, lettres de lecteur, casse, 260 caractères, caractères interdits | noms de fichiers **courts, ASCII, sans nom de projet** (« 20261112-<8 car.>.posprojet ») ; nom lisible dans le contenu, pas dans le chemin ; `isUncPath` existe `network.ts:13` | **tout** : Windows non vérifié (chantier G) |
| **Authenticité** : qui écrit dans le dossier peut tout écrire | un paquet forgé ou déposé chez une autre personne | **limite dite, non contournée** [lu : guide `13-comptes-equipe.md:226-231` — droits locaux « sans authentification »]. Gardes : jamais d'application automatique ; aperçu obligatoire (« Marie vous propose… ») ; contrôle strict du paquet comme entrée hostile (SEC-REPLAY) ; sauvegarde automatique avant application ; rien n'écrase sans accord. **Aucune signature ni clé n'est ajoutée** (ce serait une nouvelle couche de sécurité gelée) | — |

### 3.2 Options de conception

**(A) Fichiers de changements en ajout seul, par poste.** *Fonctionnement* : chaque PC écrit ses opérations dans son propre fichier du dossier ; chacun lit celles des autres et les rejoue. *Réutilise* : capture et journal (`journal.ts`), ordre `orderOperations`, `hlc.ts`, rejeu sous le compte auteur. *À écrire* : tout ce que fait le point : ordre global stable (une opération arrivée tard oblige à **défaire puis rejouer** celles qui la suivent, car les opérations sont des appels d'API dont le résultat dépend de l'état), attribution des références lisibles (`refsOf`, `authority.ts:2808`), contrôle des droits, détection de conflits sans `baseSeq` global, compaction, état de départ d'un PC neuf. *Limites* : références définitives impossibles hors ligne ; droits retirés non garantis ; coût de relecture croissant. *Impose* : changement de modèle et migration, format versionné, **comptes** (les opérations sont rejouées « sous le compte auteur »). *Effet* : couvre (a), (b), (c) en théorie ; coût [H] **45 à 90 $**, explose avec : défaire/rejouer, compaction, droits. **Non recommandée.**

**(B) Paquet de projet** (instantané complet d'un projet) *avec ou sans fusion*. *Fonctionnement* : « Donner » fabrique un fichier unique contenant le projet seul ; l'autre PC le vérifie, l'applique, et devient le détenteur. *Réutilise* : archive de sauvegarde (`backup/archive.ts` : manifeste + SHA-256), réduction d'une copie à un périmètre (`sync/reduced.ts:1-12`, périmètres `tableScopes`), contenus par empreinte (`contents`), « Dossier des documents », écriture atomique (`files.ts:354`), historique. *À écrire* : sélection des lignes d'**un** projet dans l'ordre des dépendances, application avec **identifiants conservés** (UUID : pas de collision entre espaces) mais `events.seq` renuméroté localement, méthode utilisée par le projet (version de méthode, immuable, jointe si absente), table de relais, contrôle « le projet n'a pas changé depuis ». *Limites* : un seul écrivain à la fois ; pas de fusion sans tranche 4. *Impose* : **une migration** (table de relais) → contrôle `migrations-frozen` (`tests/unit/migrations-frozen.test.ts` : une migration intégrée est figée ; on **ajoute** une migration, on n'en modifie aucune) ; contrat additif ; format versionné et validé ; **ni compte, ni point**. *Effet* : couvre (a), (b) ; (c) seulement avec la tranche 4. Coût [H] **tranches 1 à 3 : 30 à 55 $** (§5).

**(C) Point de synchronisation hébergé** (le mécanisme actuel). *Fonctionnement* : un PC ou serveur fait tourner le point ; les autres s'inscrivent (comptes, jeton, adresse, empreinte). *Réutilise* : tout. *Apport du dossier réseau* : **aucun pour le point lui-même** (sa base ne peut pas y vivre, c10) ; il pourrait seulement porter l'adresse du point et des sauvegardes. *Limites* : point « doit rester allumé » (c5) — **le propriétaire n'en garantit aucun** ; parcours lourd (c7) ; jamais essayé sur deux PC (c8). *Effet* : couvre (a), (b), (c) **si** quelqu'un tient le point allumé ; sinon rien. Coût de construction ≈ 0 pour le moteur, mais **recette à deux PC réels et simplification du parcours** (chantier d'axe F, non chiffré ici [H : 15 à 35 $ pour rendre le parcours compréhensible]).

**(D) Hybrides.** *D1* = **B sans fusion** (relais à écrivain unique) — c'est la recommandation de départ. *D2* = D1 + **fusion à trois états des paquets** (l'ancêtre commun est le dernier paquet échangé, gardé localement) : c'est la tranche 4. *D3* = boîte aux lettres du dossier + point porté tour à tour par le PC allumé : cumule les contraintes de A et de C ; **écartée**.

### 3.3 Recommandation [proposé]

**D1 maintenant (tranches 1 à 3), D2 plus tard si un usage réel le réclame.** Elle **abandonne** : la synchronisation continue et automatique ; l'écriture simultanée sur un même projet (c) ; la garantie « le point fait foi » (chaque PC reste maître de sa copie) ; « mon compte sur n'importe quel PC » (RC-7), qui reste porté par la sauvegarde. Elle **conserve** : tout ce qui existe pour les équipes avec point (inchangé), la simplicité pour la personne seule, l'absence de serveur, de compte et de code.

---

## 4. Remplacement temporaire, reprise définitive, identité minimale

### 4.1 Remplacement temporaire

**Données** [proposé] (une ligne par projet et par relais, table neuve « relais ») : projet ; sens (« je l'ai prêté » / « on me l'a prêté ») ; nom de l'autre personne ; **niveau** (voir plus bas) ; début ; **date de fin** (facultative pour une reprise définitive) ; état (proposé, en cours, rendu, annulé, repris) ; numéro de génération ; **tête de l'historique** du projet au moment du don (identifiant du dernier événement) ; motif (obligatoire pour une reprise sans accord).

**Qui est propriétaire pendant ce temps ?** Dans un espace individuel il n'y a pas de comptes : « propriétaire » = **la personne qui tient le projet sur son PC**. Choix retenu [proposé] : **le projet change de main** (« transfert avec retour ») ; ce n'est pas un « relais en Modification » de l'ancien propriétaire, qui suppose un espace commun. Conséquences : Marie peut tout faire (y compris le rendre, le donner à un tiers, le clôturer, le supprimer) ; pour éviter qu'un projet prêté soit « donné plus loin » par erreur, l'écran dit « Ce projet appartient à Paul ; vous le tenez jusqu'au 14/11 » et **Donner/clôturer/supprimer demandent une confirmation renforcée** [proposé ; règle de présentation, pas de droit]. *Dans un espace d'équipe*, le partage actuel (Lecture/Modification, `service.ts:4507`) et le transfert (`:4522`) restent inchangés ; une **date de fin** et un rappel pourraient s'y ajouter plus tard (petite table, hors tranches 1-4) [ouvert].

**Ce que garde l'ancien propriétaire** : par défaut **Lecture** de sa copie figée (voir « gel »), rien d'autre. Il peut **reprendre la main** (voir plus bas). Ce niveau est un réglage de **présentation** : en espace individuel rien n'empêche techniquement un PC d'écrire dans sa propre copie ; c'est pourquoi le **gel** est une décision (n° 6).

**Gel du projet prêté** [ouvert/proposé] : (i) *souple* — bandeau « Chez Marie jusqu'au 14/11 » + confirmation avant toute modification, la divergence étant de toute façon détectée au retour ; (ii) *strict* — écritures du projet refusées. Le strict suppose un garde d'écriture par projet dans le noyau (un précédent existe pour les projets clôturés : `CORR-UC22-CLOTURE-ENR`, registre l. 187) ; les fichiers du noyau sont dans une file « une tranche à la fois » du registre (zone UC08/SD) : à demander à ORCH (P-6). Je recommande **souple d'abord**, strict si le garde se révèle simple.

**À la date de fin** : **jamais de changement de droits silencieux** [proposé]. Chez Marie : « Le relais de Paul se terminait le 14/11. Rendre le projet · Prolonger jusqu'au… · Garder » ; chez Paul : « Marie devait vous rendre le projet. Prolonger · Lui redemander · Reprendre la main ». Si les PC sont éteints ce jour-là : les bandeaux s'affichent **à la prochaine ouverture** (calcul à l'ouverture, pas de tâche planifiée du système, comme le point : « jamais de tâche planifiée du système », `POINT_SYNCHRONISATION.md` §1). Horloge fausse : la date est comparée à l'horloge du PC, **affichée avec le jour du PC** ; au pire un bandeau trop tôt ou trop tard, jamais un effet sur les données. Un rappel par e-mail ou notification dépend de **A4-CORBEILLE-RAPPELS** (dépendance éventuelle de la tranche 3) [ouvert].

**Prolongation, retour anticipé, remplaçant absent** : prolonger = modifier la date des deux côtés au prochain échange (message dans le dossier) ou, à défaut, sur chaque PC séparément (la date de l'autre est « annoncée » jusqu'à confirmation) ; retour anticipé = « Rendre » à tout moment ; **remplaçant lui-même absent** : Paul demande le retour ; faute de réponse il « reprend la main » sur la dernière copie déposée de Marie ou sur la sienne (choix explicite, §6).

**Retour propre** [proposé] : Paul voit la **synthèse « pendant votre absence »**, calculée par **différence d'identifiants d'événements** entre son historique et celui du paquet reçu (pas par `seq`, qui est local : `modules/core/migrations.ts:132`), regroupée par jour et par personne (le nom d'auteur est stocké dans l'événement : `actor_name`, même fichier l. 136) ; il compare, puis « Reprendre ». **S'il a aussi écrit pendant l'absence** : sa tête d'historique ≠ celle du don ; le paquet n'est pas appliqué ; deux choix honnêtes : « Garder ma version » (le paquet de Marie est conservé tel quel dans le dossier, jamais effacé) ou « Ouvrir la version de Marie comme un projet à part » ; la fusion, c'est la tranche 4. **Jamais d'écrasement silencieux ; jamais de perte** (les deux versions existent encore quelque part).

### 4.2 Reprise définitive

- **Mécanisme** : le même que le don, avec « Donner définitivement » ou « Reprendre ce projet » (motif obligatoire), c'est-à-dire le transfert existant (c1) transposé aux espaces individuels.
- **Ancien propriétaire injoignable ou parti** : *qui décide ?* Il n'y a pas d'administrateur dans un groupe de chefs de projet sans équipe. Proposition [proposé] : **toute personne inscrite au dossier peut reprendre le dernier paquet déposé**, avec motif obligatoire, inscrit à l'historique du projet et affiché à l'ancien propriétaire s'il revient. Cela suppose la confiance dans l'accès au dossier (limite c13, dite) ; variante plus stricte : exiger le nom du responsable (N+1) saisi à la main — **décision 5**.
- **Ses accès, ses documents, ses fichiers propres** : l'ancien propriétaire perd l'écriture ; ses **documents rangés dans le dossier partagé** y restent (les paquets n'y touchent pas) ; ses **documents sur son PC** ne voyagent que s'ils ont été joints au paquet (donc pas si Paul est injoignable et n'avait rien déposé : à dire à l'écran) ; **enregistrements et transcriptions restent sur son PC** [déduit de l'état initial du point : `POINT_SYNCHRONISATION.md` §2].
- **Copie de secours** : bouton « Mettre à jour ma copie de secours dans le dossier » par projet (dépôt d'un paquet « pour moi-même et mes collègues »), rappel facultatif (A4). Sans ce geste, la reprise sans l'ancien est impossible : c'est la limite de principe d'un dossier qui n'est pas une source de vérité.

### 4.3 Identité minimale

- **Sans compte** : chaque PC choisit « Votre nom » une fois ; le dossier d'échange contient une boîte par nom (un sous-dossier créé à l'inscription). Une faute de frappe crée une autre boîte : la liste des destinataires est tirée des boîtes **existantes** (pas de saisie libre). Deux personnes de même nom : l'écran demande de distinguer (« Marie D. », « Marie L. ») [ouvert]. [lu, ancien] `COLLABORATION.md` §2 (2026-09-27) dit « un nom saisi sur le poste » pour l'identité en mode individuel : **à reconfirmer dans le code** [ouvert].
- **Parties de la mise en équipe nécessaires** : aucune pour cette voie. Comptes, code local, invitation, clé de récupération, reverrouillage, point, jeton, certificat : **non nécessaires**.
- **D-58** [confirmé comme choix d'ORCH, à réévaluer] : (1) deuxième compte sur un poste rejoint → **non concerné** (pas de compte) ; (3) tâches de fond au lancement « en attente de reprise » → **non concerné** pour les espaces individuels. Il redeviendrait concerné si la décision 4 conduisait à ouvrir la voie aux espaces d'équipe, ou si l'option C était retenue.

---

## 5. Plus petit usage, tranches, preuve

**Plus petit usage** [proposé] : **relais à écrivain unique par paquet de projet** entre espaces individuels. Il couvre (a) et (b) ; il ne couvre pas (c). Ajouter (c) = tranche 4 (fusion), ou option C.

Les fichiers ci-dessous sont **listés, pas modifiés**. « Responsable » = ligne du registre trouvée aujourd'hui ; pour un fichier d'autrui, puce attendue de la future fiche : « chemin (uniquement ce qui change ; passage à demander à ORCH, P-6) ». Les noms de fichiers d'essai neufs commencent par `f1-` ; je n'ai **pas** relu l'attribution ligne par ligne pour chacun : à refaire par ORCH à la rédaction de F1 (CTRL-5) [ouvert].

### Ordre et dépendances

`SEC-REPLAY-IDENTIFIANTS` **avant** tout échange réel (tranche 1 en dépend : un paquet reçu est une entrée hostile) → T1 → T2 → T3 (→ T4 facultative). A1 pour la visibilité des écrans (rien ne s'affiche tant qu'on ne partage pas) ; A4 pour un rappel de fin de relais (dépendance éventuelle de T3).

### T1 — Paquet de projet : fabriquer, vérifier, appliquer  [H] 12 à 22 $
- *UC* : UC-42, UC-03, UC-25, UC-27. *Objet* : « donner » = fabriquer un fichier d'**un** projet ; « reprendre » = le vérifier en entier puis l'appliquer ; fichier choisi à la main (clé USB, courriel possibles).
- *Fichiers* : **nouveau** module `src/backend/modules/exchange/**` et `tests/*/f1-*` (F1) ; `src/backend/modules/registry.ts` (inscription du module ; responsable non trouvé par grep : **à demander à ORCH**, P-6) ; `src/core/contracts/api/index.ts` (contrat additif : COORD d'après la ligne `TECH.contrat-k14-c5` du registre, l. 441) ; `src/backend/modules/backup/archive.ts` et `src/backend/modules/sync/reduced.ts` **lus seulement, réutilisés** (SAV et K ; si une aide doit être exposée : puce P-6).
- *Contrat et migration* : contrat additif **oui** (`exchange.*`) ; migration **oui** — table « relais » (module neuf, migration neuve : `migrations-frozen` n'est pas touché, mais son essai de liste `INTEGRATED` doit recevoir la nouvelle ligne). *Pourquoi un changement du modèle* : il faut mémoriser qui tient le projet, jusqu'à quand et à partir de quel état ; rien dans les tables actuelles ne le porte (c2).
- *Essais à écrire d'abord (rouges)* : `f1-paquet-aller-retour` (un projet exporté puis appliqué dans un autre espace est identique, par empreinte de tables du projet) ; `f1-paquet-hostile` (identifiants `../x`, absolus, noms réservés, octet nul → refus, rien d'écrit) ; `f1-paquet-partiel` (fichier tronqué ou sans index → ignoré, signalé) ; `f1-paquet-version` (version plus récente refusée avec message) ; `f1-paquet-deja-presente` (projet de même identifiant : refus ou « comme copie », jamais écrasement) ; `f1-paquet-sans-modifier-ailleurs` (les autres projets de l'espace d'origine **ne figurent pas** dans le paquet : recherche de leurs identifiants) ; `f1-paquet-methode` (méthode absente chez le receveur : jointe) ; `f1-paquet-equipe-refuse` (espace d'équipe : refus clair).
- *Statut visé* : intégré (Linux).

### T2 — Dossier d'échange : boîtes, dépôt, relecture  [H] 8 à 15 $
- *UC* : UC-42, UC-25. *Objet* : réglage **du poste** (hors espace, comme « Dossier des documents ») ; inscription (nom) ; une boîte par personne ; dépôt atomique ; liste « reçus » relue à l'ouverture et à la demande ; refus si injoignable ; « copie de secours ».
- *Fichiers* : `src/backend/modules/exchange/**` (F1) ; `src/backend/app/settings.ts` (réglage ; fichier d'autrui, ligne registre l. CH-79 : puce P-6) ; réutilise `util/files.ts:299-305,354` (COORD, lecture) et le modèle `documents/folder.ts` (lecture seule) ; écran `src/renderer/features/exchange/**` (F1) ; menu : A1 (tout libellé via ORCH).
- *Contrat / migration* : contrat additif oui ; migration **non** (réglage du poste).
- *Essais d'abord* : `f1-dossier-injoignable` (refus, rien écrit, projet inchangé) ; `f1-dossier-fichier-partiel` (nom temporaire visible, ignoré) ; `f1-dossier-visibilite-differee` (dépôt visible après délai : message « rien reçu pour l'instant ») ; `f1-dossier-disparait-en-cours` (coupure pendant l'écriture : ni paquet entier ni fichier tronqué ne reste) ; `f1-dossier-verrou-transitoire` (nouvelle tentative bornée) ; `f1-dossier-deux-depots` (deux dépôts simultanés : deux fichiers, aucun écrasé) ; `f1-boite-nom-invalide` (nom de boîte hostile refusé).
- *Statut visé* : intégré (Linux, dossier simulé).

### T3 — Relais : dates, rappel, retour, synthèse  [H] 10 à 18 $
- *UC* : UC-42, UC-36 (transfert, lu), UC-03 (retour). *Objet* : « Donner jusqu'au… », « Rendre », « Prolonger », « Reprendre la main », « Reprendre sans l'ancien (motif) », synthèse « pendant votre absence », divergence détectée.
- *Fichiers* : `src/backend/modules/exchange/**`, `src/renderer/features/exchange/**` (F1) ; `src/renderer/features/projects/ProjectPage.tsx` (bandeau « Chez Marie… » : fichier d'autrui, responsable à relever au registre par ORCH ; puce P-6) ; garde d'écriture strict éventuel dans `src/backend/modules/core/**` (file « une tranche à la fois » du registre : P-6, **seulement si décision 6 = strict**).
- *Contrat / migration* : contrat additif oui ; migration **non** (si la table de T1 suffit).
- *Essais d'abord* : `f1-relais-aller-retour-a` (scénario a de bout en bout, deux espaces) ; `f1-relais-reprise-sans-ancien` (b, avec motif) ; `f1-relais-date-passee` (aucun changement de données, bandeaux) ; `f1-relais-horloge-fausse` ; `f1-relais-divergence` (l'ancien propriétaire a écrit : paquet non appliqué, rien perdu) ; `f1-relais-synthese` (différence par identifiants d'événements ; `seq` différents) ; `f1-relais-croise` (deux remplacements croisés : le second est refusé) ; `f1-relais-jamais-termine` (reste « en cours », sans effet).
- *Statut visé* : intégré (Linux, dossier simulé).

### T4 (facultative) — Fusion à trois états  [H] 15 à 30 $
- *Objet* : (c). Ancêtre = dernier paquet échangé conservé localement ; écarts par élément et champ ; arbitrage humain ; réutiliser l'écran `ConflictsSection.tsx` seulement après lecture (il est lié aux conflits du point : **non établi**).
- *Fichiers* : `src/backend/modules/exchange/**` (F1) ; `src/renderer/features/sync/ConflictsSection.tsx` (K ; puce P-6).
- *Explose avec* : réunions (notes), documents versionnés (refus de concurrence : voir D-56), références lisibles et codes de projet en double (`reference`, `project-code`, `protocol.ts:179`).
- *Essais d'abord* : `f1-fusion-champ-different`, `f1-fusion-meme-champ`, `f1-fusion-supprime-modifie`, `f1-fusion-documents-versions`.

### Preuve à deux PC réels (pas à pas, style `docs/VERIFICATION_DEUX_PC.md`)

*Préalable* : même version sur A et B ; un vrai dossier réseau accessible aux deux ; un **vrai fichier non confidentiel** (Word ou PowerPoint) rangé dans un projet d'essai ; noter OS, type de partage, antivirus, mode réseau.

| Étape | PC A (Paul) | PC B (Marie) | Attendu | Noter |
|---|---|---|---|---|
| E1 | « Choisir le dossier d'échange », nom « Paul » | idem, nom « Marie » | Deux boîtes visibles dans le dossier | chemin exact (UNC ou lecteur) |
| E2 | Projet d'essai + document Word + réunion → « Donner le projet » à Marie, fin dans 2 jours | — | Message de dépôt ; projet marqué « Chez Marie » | durée du dépôt |
| E3 | — | « Actualiser » puis « Reprendre » | Projet identique, document ouvrable, historique complet | délai de visibilité ; antivirus ? |
| E4 | — | modifier 3 éléments, ajouter une décision → « Rendre » | Dépôt dans la boîte de Paul | |
| E5 | « Actualiser » | — | Synthèse « Pendant votre absence : … » exacte, puis reprise | écart de la synthèse avec la réalité |
| E6 | Débrancher le dossier (VPN coupé) → « Donner » | — | Refus clair, rien d'envoyé, rien perdu | message exact |
| E7 | — | Éteindre B pendant le retour, rallumer | Don reçu à l'ouverture, rien perdu | |
| E8 | Écrire dans le projet **après** l'avoir donné, puis recevoir le retour | — | Divergence signalée, rien écrasé | choix proposés |
PASS / FAIL pour chaque étape, comme dans `VERIFICATION_DEUX_PC.md`.

*À défaut* : **deux instances de l'application sur un dossier partagé simulé** (deux dossiers de données distincts, comme `tests/qualite/equipe-deux-instances.spec.ts:1-14`), avec pannes injectées : fichier partiel, visibilité différée, dossier qui disparaît, verrou transitoire. Statut alors « intégré (Linux), dossier simulé » — **jamais « vérifié »**. Ce que le dossier simulé **ne prouve pas** : SMB réel (verrous, renommage atomique, liens physiques), cache du client réseau, antivirus, Windows (UNC, casse, 260 caractères), latence, horloges réelles, comportement avec un **vrai** fichier Word ou PowerPoint (ouverture réelle par Office). Sans vrai fichier dans le projet, la limite est écrite. Deux PC réels sous Windows : chantier G.

**Total** [H] : T1 à T3 ≈ **30 à 55 $** ; T4 ≈ 15 à 30 $. Repères du dépôt (non calibrés) : DOC-2 14 à 25 $ ; clé de récupération 3 à 4 $ ; version en attente 31 à 52 $ (jamais confirmé).

---

## 6. Relecture adversariale

| # | Cas | Ce qui casserait | Ce que verrait l'utilisateur | Garde proposée | Essai à écrire | Verdict |
|---|---|---|---|---|---|---|
| 1 | **Perte de données** | un paquet appliqué à moitié ; la copie de l'ancien propriétaire écrasée | un projet incomplet | application **tout ou rien** après vérification des empreintes ; sauvegarde automatique avant application ; jamais d'effacement du paquet ni de l'ancienne copie | `f1-paquet-partiel`, `f1-paquet-aller-retour` | **à parer** |
| 2 | **Conflit silencieux** | deux écrivains, le dernier gagne sans le dire | des données de l'un disparues | tête d'historique comparée avant application ; en cas d'écart : refus + deux choix explicites | `f1-relais-divergence` | **à parer** |
| 3 | **Projet divergent** entre deux PC | deux versions « officielles » | chacun croit être à jour | marqueur de génération + tête d'historique dans le relais ; contrôle à l'ouverture de la boîte ; empreintes de tables par projet (brique de `concordance.ts:37`, à restreindre au projet) | `f1-relais-croise` | **à parer** (la restriction par projet est à écrire : **ouvert**) |
| 4 | **PC restauré d'une ancienne sauvegarde** | le relais restauré dit « prêté » alors que le projet est revenu, ou « chez moi » alors qu'il a été repris | état de relais faux ; ancien travail qui réapparaît | à l'ouverture, comparer le relais local aux paquets de la boîte ; afficher « Ce projet a changé de main depuis votre sauvegarde » ; ne rien appliquer seul (il n'y a pas de rejeu d'opérations en voie B : aucun risque de « retour en arrière silencieux » par rejeu, contrairement à l'option A) | `f1-relais-restaure` | **à parer** |
| 5 | **Dossier restauré d'une ancienne sauvegarde** | d'anciens paquets réapparaissent | un don « neuf » qui est vieux | génération + date de création dans le paquet ; un paquet de génération inférieure à celle connue est refusé ou proposé « comme copie » | `f1-paquet-perime` | **à parer** |
| 6 | **Droit retiré** (hors ligne, ou entre écriture et fusion ; sorte `right-removed`, `protocol.ts:179`) | — | — | **sans objet** en voie B (pas de droit ni de rejeu). Il redevient réel en espace d'équipe et dans l'option A | — | **hors périmètre**, dit |
| 7 | **Horloge fausse** | date de fin trompeuse ; rien d'autre | un bandeau trop tôt ou trop tard | aucune décision de droit sur l'horloge ; avertissement si l'écart avec le fichier dépasse 5 min | `f1-relais-horloge-fausse` | **acceptable** |
| 8 | **Fichier du dossier modifié, supprimé ou forgé** (maladresse ou tiers) | paquet altéré, remplacé, déposé chez la mauvaise personne | refus « fichier altéré » ou, pour un faux bien formé, une proposition à confirmer | empreinte + contrôle d'entrée hostile ; jamais appliqué sans aperçu ; **pas d'authenticité** : limite dite | `f1-paquet-hostile`, `f1-paquet-altere` | **maladresse : à parer ; tiers malveillant : acceptable, dit** |
| 9 | **Deux remplacements simultanés ou croisés** (Paul→Marie et Marie→Paul) | boucle ou deux « chez l'autre » | écran incohérent | un seul relais « en cours » par projet ; le second est refusé avec la raison | `f1-relais-croise` | **à parer** |
| 10 | **Remplacement jamais terminé** | projet « prêté » éternellement | bandeaux répétés | aucun effet automatique ; rappel manuel ; « Reprendre la main » toujours possible | `f1-relais-jamais-termine` | **acceptable** |
| 11 | **Propriétaire disparu** | personne ne détient les données | impossibilité de reprendre | copie de secours déposée ; sans elle : **impossible**, dit ; reprise avec motif | `f1-relais-reprise-sans-ancien` | **partiellement à parer ; le reste hors périmètre** |
| 12 | **Copie à la main du dossier de données d'un PC à l'autre** | deux PC avec le même espace et la même identité ; correction LK6-1 de `P-equipe.md` : « on rejoint, on ne copie pas » (non relue ici) | confusion de postes | la voie B n'utilise pas le dossier de données ; la **sauvegarde** et le paquet sont les chemins prévus ; aucune consigne de copier un espace | — | **hors périmètre, dit** |
| 13 | **Coupure en pleine écriture** | fichier tronqué dans la boîte | paquet illisible | nom temporaire + index écrit en dernier + renommage ; lecteur ignore ce qui n'est pas vérifiable | `f1-dossier-disparait-en-cours` | **à parer** |
| 14 | **Croissance sans fin** | dossier plein de paquets | lenteur | un paquet par dépôt, jamais cumulatif ; purge **manuelle** ; plafond de taille | `f1-dossier-plafond` | **acceptable avec purge manuelle** |
| 15 | **Paquet reçu dans un espace d'équipe** | lignes insérées sans opération capturée : le point ne les connaît pas, divergence de réplication | état incohérent entre postes de l'équipe | **refuser** l'import dans un espace d'équipe (T1) | `f1-paquet-equipe-refuse` | **à parer** |
| 16 | **Version différente de l'application** | paquet incompris | message | version du format dans le paquet ; refus d'un format plus récent | `f1-paquet-version` | **à parer** |

**Relecture de mon propre document** : *scénario non couvert ?* (c) — assumé. *Statut « vérifié » indu ?* aucun. *Jargon dans un texte d'écran ?* « paquet » est écarté des écrans ; « relais » est le mot du guide (`13-comptes-equipe.md:184-185`). *Règle de sécurité affaiblie sans le dire ?* aucune ; **limite dite** : pas d'authenticité dans le dossier (c13) ; une signature serait une nouvelle couche gelée. *Dépendance cachée à un serveur, cloud ou abonnement ?* aucune pour la voie B ; l'option C en dépend. *Nuance sur RC-18* : signalée en décision 1. *Point faible que je vois encore* : l'hypothèse que **toute** écriture d'un projet laisse une trace d'historique et que **tous** les modules à données de projet déclarent leur périmètre (`risks` absent de la liste) — si c'est faux, le paquet est incomplet ; c'est le premier essai à écrire (`f1-paquet-aller-retour` par module).

---

## 7. Décisions à rendre au propriétaire (dix)

1. **ProjectOS dépose et lit des paquets dans le dossier réseau ?** Options : oui sur geste seulement / non (alors option C ou rien). **Recommandation : oui**, jamais en continu ; nuance de RC-18 (« ProjectOS synchronise lui-même les fichiers » refusé) : un paquet est un échange ponctuel, pas une synchronisation. Effet : débloque T1 à T3.
2. **Plus petit usage = relais à écrivain unique (a, b)** : oui / non (exiger aussi (c) tout de suite : +15 à 30 $, risque élevé). **Recommandation : oui.**
3. **Cas (c), deux personnes en même temps** : attendre / fusion (tranche 4) / point. **Recommandation : attendre un usage réel.**
4. **Espaces d'équipe existants** : ils gardent le partage actuel (Lecture/Modification, transfert) et **ne reçoivent pas** de paquet ? **Recommandation : oui** ; coût 0 ; effet : deux chemins coexistent (équipe avec point, relais par dossier), à expliquer simplement.
5. **Qui peut reprendre sans l'accord de l'ancien propriétaire** : toute personne inscrite au dossier avec motif tracé / seulement avec le nom du responsable / personne. **Recommandation : toute personne inscrite, motif obligatoire, trace visible de l'ancien.** Effet : confiance dans l'accès au dossier (limite c13).
6. **Projet prêté : gel souple ou strict ?** Souple = bandeau + confirmation ; strict = écriture refusée (+3 à 8 $ [H], fichiers du noyau, P-6). **Recommandation : souple d'abord.**
7. **Copie de secours** : bouton manuel + rappel facultatif / dépôt automatique. **Recommandation : manuel.** (Automatique = tâche de fond à l'arrêt/au lancement : touche D-58 (3).)
8. **Documents et fichiers du projet** : joints au paquet avec plafond (à fixer, par exemple 500 Mo [H]) / seulement ceux du « Dossier des documents ». **Recommandation : joindre ce qui n'est pas déjà dans le dossier partagé, avec plafond et message clair.**
9. **Changement du modèle de données (une table neuve + migration) et nouveau module** : d'accord ? **Recommandation : oui** (D-59 retire le gel du modèle) ; coût compris dans T1.
10. **Rester gelé : invitations, clé de récupération, reverrouillage** — **non nécessaires** à cette voie ; D-58 (1) et (3) **non concernés**. Seraient nécessaires **en partie** seulement si vous choisissiez l'option C (points d'entrée équipe, tâches de fond « en attente de reprise »). **Recommandation : laisser gelé.**

---

## Limites

- **Aucun résultat vérifié par exécution.** Lecture seule : l'application n'a pas été lancée, aucun essai rejoué, aucune commande de test ni de build.
- **Pas de vrai partage SMB**, pas de **Windows**, pas de **deux PC réels**, pas d'**antivirus**, pas de **vrai fichier Word ou PowerPoint** : tout ce qui touche au dossier (verrous, renommage atomique, cache, latence, noms de chemins) est une hypothèse de conception, jamais un constat.
- **Coûts [H]** : hypothèses non calibrées, en dollars de session.
- **Lecture partielle** : le module `access` (≈ 5 700 lignes), `sync` (≈ 10 700) et `documents` n'ont pas été lus en entier ; c2, la présence d'un événement d'historique pour **toute** écriture de projet, et la liste exacte des tables « projet » (`risks`) sont **à vérifier** en premier par F1.
- **Recherche dans les branches** : quelques mots-clés seulement (§0) ; les commits « 1 » ne sont pas tous ouverts.
- **Registre** : seuls les responsables des zones principales ont été relevés ; l'attribution fichier par fichier est à refaire par ORCH à la rédaction de la fiche F1.
- **Identité en espace individuel** : décrite d'après `COLLABORATION.md` §2 (2026-09-27), non reconfirmée dans le code.
- Le document est **une proposition** : aucune décision métier n'est prise à la place du propriétaire.

## Références

`CLAUDE.md` ; `docs/chantiers/F0-CONC-PARTAGE.md` ; `docs/DECISIONS.md` (D-56 à D-59, l. 64-67) ; `docs/conception/PLAN_GLOBAL_2026-10-28.md` (§3, §7) ; `docs/conception/COLLABORATION.md` (§2, §3, l. 57) ; `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (§0, §2.1, §4.3) ; `docs/exploitation/POINT_SYNCHRONISATION.md` (§1, §2, §3, l. 101) ; `docs/VERIFICATION_DEUX_PC.md` (§a, §b, §d) ; `docs/guide/13-comptes-equipe.md` (l. 177-262) ; `docs/guide/08-documents-modeles.md` (l. 125-138) ; `docs/chantiers/P4B-dossier-partage.md` ; `docs/chantiers/SEC-REPLAY-IDENTIFIANTS.md` ; `docs/chantiers/DOC-2-MODELES.md` (l. 82) ; `docs/securite/SEC-F_RESEAU_SYNC.md` ; `docs/revue/INVENTAIRE_FONCTIONS_DETAIL_2026-10-27.md` (l. 467-525) ; `docs/revue/RECADRAGE_2026-10-25.md` (RC-4, 7, 16, 17, 18) ; `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` ; code : `src/backend/modules/access/service.ts`, `src/core/contracts/api/{access,backup,core}.ts`, `src/backend/sync-server/authority.ts`, `src/backend/modules/sync/{service,reduced,concordance}.ts`, `src/core/sync/{protocol,journal,operations,hlc}.ts`, `src/backend/workspace/{network,lock,manager}.ts`, `src/renderer/shell/NetworkShareNotice.tsx`, `src/backend/modules/documents/folder.ts`, `src/backend/util/files.ts`, `src/backend/db/sqlite.ts`, `src/backend/modules/core/{index,migrations}.ts`, `src/core/contracts/method.ts`, `tests/unit/migrations-frozen.test.ts` (en-tête).
