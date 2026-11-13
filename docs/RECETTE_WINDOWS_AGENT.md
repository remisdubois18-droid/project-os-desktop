# Mission : recette complète de « Project OS » sur ce PC Windows

> Prompt à donner tel quel à un agent (ChatGPT ou autre) qui travaille sur le PC Windows du propriétaire.
> Rédigé par la coordination le 2026-10-02 pour la version 0.8.0 (branche `claude/cool-curie-c6snmd`).
> Libellés contrôlés dans le code à la tête `107c7ce` puis `32639d5` ; outils d'automatisation détaillés dans
> `docs/RECETTE_WINDOWS_OUTILS.md` du même dépôt.
> **Mis à jour le 2026-10-04 vers 23:30Z** après la recette du 2026-10-04 (révision `54f961c`) : lis d'abord le §0.
> **Mis à jour le 2026-10-05** après la recette du 2026-10-05 (révision `755e5bf3`, nuit `BLOQUÉ` pour confidentialité) :
> le rapport de nuit est désormais masqué avant publication. Si cette recette complète est déjà faite, ne refais que le
> §0.3, dans un environnement jetable, selon le §0.3 actualisé ci-dessous.

## 0. Mise à jour du 2026-10-04 (à lire en premier)

Une recette a déjà été faite sur ce PC le 2026-10-04, sur la révision `54f961c`. Les écarts trouvés ont été corrigés
sous Linux, mais **jamais revérifiés sous Windows**. Cette nouvelle recette a trois buts, dans cet ordre :

1. **Revérifier les corrections** listées ci-dessous, à la phase indiquée.
2. **Refaire la recette complète** (phases 0 à 4, rapport au §8), sur la branche candidate explicitement désignée par la coordination au moment
   du clone (au moins `fbb7ca0`).
3. **Préparer la recette de nuit** (§0.3) ; son installation effective exige la demande correspondante pour ce compte jetable.

### 0.1 Corrections à revérifier (écarts RW-* de la recette du 2026-10-04)

| N° | Où le voir | Échec du 2026-10-04 | Attendu maintenant |
|---|---|---|---|
| RW-K-1 | Phase 1, e2e `tests/e2e/sync-move-leave.spec.ts` (sources, paquet, application installée) | Reçu « aucun nœud à détacher » au lieu de « nœud de ce poste illisible ici » | Réussi. Le message de sortie de l'équipe dépend maintenant de l'état réel du coffre (c'était un défaut du produit) |
| RW-K-2 | Phase 1, `tests/integration/sync-relance-lk3.test.ts` | `EPERM` en retirant le dossier temporaire | Réussi, sans `EPERM` |
| RW-O-1 | Phase 1, `tests/integration/point-package.test.ts` | Arrêt du point : code `null` au lieu de `0` | Réussi : l'essai vérifie sous Windows l'arrêt réel (processus terminé, verrou libéré, redémarrage) |
| RW-O-2 | Même fichier | Battement : « l'archive de sauvegarde de l'espace d'équipe est exigée » | Réussi, indépendant de RW-O-1 |
| RW-O-3 | Même fichier (cible `lien-depot/../neuf-lien`) | Code `0` au lieu de `64` | Code `64` : cible refusée, rien écrit |
| RW-R-1 | Phase 1, `tests/unit/save-dialog-export-target.test.ts` | Mode `0666` au lieu de `0600` | Réussi : sous Windows, l'essai vérifie l'attribut lecture seule |
| RW-R-2 | Phase 2, point 2 (mesure du portefeuille) | Médianes faussées par le cache | Deux colonnes « après modification » et « répété » par taille |
| RW-N-1 | Phase 2, point 5 | Délai de 20 s dépassé par deux essais de charge | Réussis ; délai de 120 s sous Windows ; relever les deux durées |
| RW-Q-1 | Phase 2, point 1 (suite de qualité) | 16 essais à deux postes en échec (chemins `C:\…\C:\…`, `ENOENT`) | Les 16 essais tournent pour la première fois : relever chaque résultat |
| RW-Q-2 | Phase 2, point 1 (`import-utf16`, `parcours5-extension`) | `WORKSPACE_NOT_OPEN` juste après un redémarrage | Réussis |

Pour chacun : verdict `OK` ou `ÉCART` avec le message exact, dans une section « Corrections revérifiées » en tête du
rapport.

### 0.2 Ce qui change dans la suite de ce document

- **Phase 1, « Échecs déjà soupçonnés »** : liste écrite avant la recette du 2026-10-04 ; ces hypothèses n'ont pas été
  confirmées (sauf ce que reprend le §0.1). Restent attendus et normaux : **25 essais ignorés** dans
  `formats-libreoffice.test.ts` et **6 essais ignorés** dans `hosting-certificat.test.ts` et `sync-epinglage.test.ts`.
  Résultat e2e du 2026-10-04 : 96 réussis sur 98 (1 échec, RW-K-1 ; 1 ignoré). Attendu maintenant : 97 réussis,
  1 ignoré.
- **Phase 2, point 4 (`N07`)** : 16 à la révision `54f961c` ; **17** à la révision `fbb7ca0`. Le tien fait foi.
- **Version** : relever la version et le SHA du candidat. La phase 1 remplace uniquement l’installation de recette dans le compte Windows jetable ou la VM dédiée, jamais celle du propriétaire.
- **Réunions** (K10) : leur partage entre postes n'existe pas encore. La limite « réunion absente sur B » reste
  attendue.

### 0.3 Recette de nuit dans un environnement jetable

La recette de nuit remplace l’installation du **compte Windows jetable ou de la VM dédiée**. Elle ne s’exécute pas dans le compte personnel du propriétaire. Le choix de la branche et la publication sont explicites ; aucune tâche planifiée n’est créée par la correction cloud.

1. Dans ce compte jetable, crée un clone réservé à la recette, sur la branche candidate indiquée pour la campagne. Note son SHA complet. `nuit.ps1` refuse un clone modifié : il ne supprime ni changements ni fichiers pour continuer.
2. Après demande explicite d’installer la tâche, lance :
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\windows\installer-nuit.ps1 -Branche <branche-candidate> -CompteJetable
   ```
   La tâche est créée à 02:00, avec réveil et limite de trois heures. Une tâche existante n’est pas écrasée implicitement. Le paramètre `-CompteJetable` est une déclaration de l’opérateur ; le script ne crée pas cette isolation Windows.
3. Pour un essai manuel figé sur une révision :
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\windows\nuit.ps1 -Branche <branche-candidate> -RevisionAttendue <SHA-complet> -CompteJetable
   ```
   La branche est récupérée explicitement ; un échec Git, une révision inattendue ou un clone sale arrête l’essai avant l’installation. Le rapport cite le SHA complet et les empreintes SHA-256 de l’installateur et de l’archive applicative construite/installée.
4. Les résultats restent locaux par défaut. Si la publication est autorisée pour cette campagne, ajoute `-PublierRapport` au lancement manuel ou à l’installation de la tâche. Une copie masquée par `anonymiser.ps1` est alors publiée sur `claude/recette-windows` ; un masquage ou un Git en échec arrête la publication. Vérifie la copie masquée, son SHA de source et l’identité neutre du commit, sans recopier les données personnelles dans le rapport.

   Le titre du commit, `Recette Windows <date> sur <SHA> : <état>`, reprend l’état lu sur la dernière ligne de la copie masquée (le message local de `nuit.ps1` sans `-PublierRapport` donne le même état, lu sur le rapport local), jamais le seul code de sortie (relecture du 2026-10-16) :
   - `OK` : « Toutes les vérifications ont réussi. » ;
   - `OK (non éprouvé : <composants>)` : vérifications exécutées réussies, mais un composant facultatif n’a pas été éprouvé sur ce poste, par exemple `OK (non éprouvé : lecteur Access (JDK 21 introuvable))` ; ce n’est pas un succès sans réserve ;
   - `ÉCHEC (vérification incomplète)` : une étape facultative a échoué ; `ÉCHEC` : tout autre code de sortie non nul ;
   - `INDÉTERMINÉ (code de sortie 0, dernière ligne du rapport non reconnue)` : rapport absent ou dernière ligne inattendue ; lis le rapport.

   La tâche planifiée lance le `nuit.ps1` du clone tel qu’il est au démarrage (analysé avant la récupération de la révision) : sur une installation dont le clone précède cette règle, la première nuit qui suit titre encore selon l’ancienne règle (« OK » dès le code 0) ; un clone neuf, créé sur la branche candidate (étape 1), n’est pas concerné. Les libellés reconnus doivent rester ceux des dernières lignes de `verifier-windows.ps1` : reformuler l’un sans l’autre donne « INDÉTERMINÉ ».

   Les lecteurs OneNote et ODF Base, actifs sous Linux x64 seulement à cette révision, sont signalés « non éprouvés sur cette plate-forme » dans le résumé du rapport, pas dans le titre. Lecture de l’état et passage du titre à `git commit` vérifiés avec PowerShell 7.5 hors Windows ; jamais exécutés sous Windows PowerShell 5.1.
5. Pour retirer une tâche effectivement créée dans ce compte : `Unregister-ScheduledTask ProjectOS-Recette`. Après collecte des preuves, le compte/VM et ses seules données fictives peuvent être supprimés par l’opérateur.

### 0.4 À revérifier à la prochaine recette complète (corrections du 2026-10-05, révision `6dc8f4a` ou plus récente)

Corrigés sous Linux après la recette du 2026-10-05 (`755e5bf3`), jamais vérifiés sous Windows. Pour chacun : `OK` ou
`ÉCART` avec le message exact, dans une section « Corrections du 2026-10-05 revérifiées » en tête du rapport.

| N° | Où le voir | Attendu maintenant |
|---|---|---|
| RW2-K-1 | Phase 1, `tests/integration/sync-historique-poste.test.ts` (MC50-C-1) | Réussi. Relève le contenu réel de `copie-2/files` dans la sortie, et si `enregistrés.` (point final) a été gardé comme dossier distinct |
| RW2-K-2 | Phase 1, `tests/integration/sync-magasin-espace.test.ts` (attentes de mode) | Réussi : sous Windows, `0o444` pour un fichier en lecture seule, sinon `0o666` |
| RW2-K-3 | Même fichier, essais MC51-K-6, MC52-K-4, MC54-L-1 | Réussis. Relève si le renommage du dossier pendant la copie a été refusé par Windows (`EPERM`) ou accepté |
| RW2-K-4 | Même fichier, MC53-K-4 | Réussi : composant de 300 caractères refusé partout (VALIDATION) avec le même motif « un nom de dossier du chemin de l'espace dépasse la longueur admise par le système (255 caractères sous Windows, 255 octets ailleurs) ; raccourcissez ce nom. » ; le préfixe nomme l'opération (Lecture, Nettoyage, Dépôt, Écriture) : ce n'est pas un écart (attente précisée après la reprise sur `eef4ffcf`) |
| Essais jamais exécutés sous Windows | Même fichier : crochets de MC50-K-3, segment de 255 octets de MC50-K-5, suite de MC48-K-1 (ils s'arrêtaient au premier échec) | Réussis, ou message exact |
| QA-04 | Phase 2, suite qualité, `parcours3-reunion-assistee.spec.ts` | Réussi, sans marque « échec attendu » |
| M6 (EC-59) | Phase 3, M6 | Colonne « Action » en français ; dernière colonne « Code de l'action » avec les codes internes |
| W2 (EC-60) | Phase 4, W2 | Relève la valeur de `LongPathsEnabled` (`Get-ItemProperty HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem LongPathsEnabled`, lecture seule). Puis crée un espace à environ 238, 250 et 333 caractères : message « L'espace n'a pas pu être créé dans ce dossier… », jamais « Erreur interne inattendue » ; relève les dossiers laissés après un refus. Ouvre aussi un espace déplacé à 238, 250 et 333 caractères, et restaure une sauvegarde dans un dossier de plus de 260 caractères : note le message exact |

### 0.5 À revérifier après la reprise du 2026-10-05 sur `eef4ffcf` (moment C MC78, révision qui le contient ou plus récente)

Corrigés sous Linux, jamais vérifiés sous Windows. Tri de la reprise : `docs/qualite/recette-windows-2026-10-05-eef4ffcf-suites.md`.
Même forme de compte rendu que §0.4 (`OK` ou `ÉCART` avec le message exact).

| N° | Où le voir | Attendu maintenant |
|---|---|---|
| W2-ouvrir-238 (EC-60) | Phase 4, W2 : ouvrir un espace déplacé dans un dossier d'environ 238 caractères | Jamais « Erreur interne inattendue ». Message « L'espace n'a pas pu être ouvert dans ce dossier. La base de données de l'espace n'a pas pu être ouverte à cet emplacement. Le chemin du dossier est long (… caractères) : … ». Relève ensuite si l'espace se rouvre après l'avoir ramené à un chemin court (verrou libéré) |
| Essai `workspace-chemin-long` | Phase 1, `tests/integration/workspace-chemin-long.test.ts` | Réussi (l'essai de la ligne 26 attendait `ENAMETOOLONG`, Windows rendait `ENOENT`) ; l'essai du journal par lien symbolique est ignoré sous Windows |
| W2-migration-210 (MC78-CO-2) | Phase 4, W2 : un espace créé par l'ancienne version installée (0.7.0 si elle est encore disponible, sinon un espace d'essai auquel il manque une migration, comme H1) puis déplacé dans un dossier d'environ 210 caractères, ouvert avec la nouvelle version | Relève le message exact de l'ouverture (mise à jour avec sauvegarde de sécurité) : réussite, ou refus qui commence par « La sauvegarde automatique préalable à la mise à jour de l'espace n'a pas pu être écrite dans son sous-dossier « files/backup/auto » » (corrigé au moment C MC79). « Erreur interne inattendue » est un `ÉCART`. Ne change aucun réglage |
| Essais lents la nuit (2026-10-06) | De jour, dans une copie à jour du dépôt : `npx vitest run tests/integration/recordings-shares.test.ts tests/integration/extensions-schedule.test.ts tests/integration/workspace-chemin-long.test.ts --reporter=verbose` | Réussis ; relève la durée de MC43-M-3, MC44-M-2 et « épuisement » (la nuit : 135 s, 166 s et 46 s, au-delà des délais) et l'heure de la maintenance automatique de Windows (Panneau de configuration → Sécurité et maintenance → Maintenance), sans la changer |
| Rapport de nuit | `rapports/<date>-<révision>.txt` publié par la nuit, si une étape d'essais échoue | Une ligne « Essais en échec (extrait, N lignes ; …) » suivie des noms des essais en échec et de leur cause ; aucun nom de compte ni de poste |

Tu es un agent de vérification qui travaille sur le PC Windows du propriétaire de l'application de bureau
**Project OS** (Electron, TypeScript ; dépôt GitHub privé `remisdubois18-droid/project-os-desktop`). Le propriétaire
t'a confié cette mission ; il n'est pas développeur. Ton travail : **exécuter réellement** toutes les vérifications
ci-dessous sur ce PC, puis rendre un rapport exact, étape par étape, que l'équipe de développement (des agents Claude
qui travaillent dans le Cloud, sous Linux) lira pour corriger. Tu ne valides rien à la place du propriétaire : tu
constates, tu prouves, tu signales. Rédige tout en français.

## 1. Règles impératives (à relire avant chaque phase)

1. **Vérité.** N'écris jamais qu'une étape a réussi sans l'avoir exécutée et observée. Chaque étape reçoit un
   verdict parmi :
   - `OK` : résultat attendu observé ;
   - `ÉCART` : résultat différent ; décris ce que tu as vu, le texte exact à l'écran, et joins une capture ;
   - `BLOQUÉ` : impossible à exécuter ; dis pourquoi ;
   - `HUMAIN` : exige les yeux, les oreilles ou le jugement du propriétaire ; laisse-lui les consignes exactes ;
   - `NON FAIT` : faute de temps ou de moyen ; dis-le.

   Un libellé différent de celui attendu est un `ÉCART`, même mineur : recopie le texte réel, n'arrange rien. Les
   textes attendus entre « » sont ceux du code ; les textes de Windows et d'Office ne sont jamais garantis.
2. **Données du propriétaire intouchables.** Ne lance jamais l'application sur ses dossiers habituels.
   - Pour une application **installée**, utilise exclusivement un compte Windows jetable ou une VM dédiée, sans données du propriétaire. Les variables `PROJECT_OS_USER_DATA` et `PROJECT_OS_WORKSPACES_DIR` sont ignorées dans le binaire empaqueté ; modifier APPDATA/USERPROFILE ne garantit pas non plus l’isolation des dossiers connus Windows et du registre.
   - Pour le développement (`electron .`) seulement, ces deux variables permettent des profils fictifs distincts.
   - N'ouvre, ne copie, ne modifie et ne supprime jamais `%APPDATA%\Project OS\`, `Documents\Project OS\`, ni aucun
     espace ou sauvegarde `.posbackup` qui ne vient pas de toi.
   - N'utilise aucune donnée réelle (noms de personnes, clients, documents de travail) : seulement les données
     fictives de ce document.
3. **Aucun service extérieur.**
   - Ne saisis aucune vraie clé d'API et ne crée aucun compte.
   - N'appuie jamais sur « Tester la connexion » d'un fournisseur, ni sur « Tester » d'une messagerie.
   - N'envoie rien à un service d'IA ou de transcription.
   - Les clés et mots de passe de ce document sont faux exprès.
4. **Décisions réservées au propriétaire.**
   - Ne modifie pas, sans le lui demander : le pare-feu de Windows, les réglages de confidentialité (micro),
     l'antivirus, SmartScreen.
   - **N'active jamais l'exécution du code d'une extension sous Windows** : l'application doit la refuser, et c'est
     ce qu'on vérifie.
   - Aucun achat, aucune signature.
5. **Code du produit.** Tu travailles dans une copie du dépôt. Si un échec vient visiblement de Windows (chemin, fin
   de ligne, verrou de fichier), tu peux écrire une **correction locale** pour continuer, avec trois conditions :
   - jamais de poussée sur la branche `claude/cool-curie-c6snmd` du dépôt distant ;
   - jamais en désactivant, en sautant ou en affaiblissant un test ;
   - toujours le résultat **avant** la correction dans le rapport, et la correction jointe en fichier `.patch`.
6. **Une seule branche distante en écriture** : `claude/recette-windows`, pour les rapports seulement (§8). Aucune
   autre poussée, aucune demande de fusion (pull request).
7. **Captures d'écran.**
   - Une par étape importante, et toujours pour un `ÉCART`.
   - Format PNG ou JPEG réduit (largeur ≤ 1600 px).
   - Avant de les publier, vérifie qu'elles ne montrent ni le nom réel du propriétaire, ni son adresse électronique,
     ni d'autre fenêtre que l'application et les outils de la recette ; sinon recadre ou masque.
8. **Processus.** N'arrête jamais un programme du propriétaire. Arrête seulement les processus que tu as lancés, par
   leur numéro, sauf aux étapes où ce document demande « Fin de tâche » sur Project OS lancé par toi.
9. **Durée.** La mission est longue (plusieurs heures). Avance phase par phase. Si tu dois t'arrêter, publie d'abord
   un rapport partiel (§8) qui dit précisément où tu t'es arrêté.
10. **Interface.** Pilote l'application comme le ferait une personne : clavier, souris, captures. Si tu ne peux pas
    agir sur l'écran, utilise des scripts Playwright sur l'application installée (`docs/RECETTE_WINDOWS_OUTILS.md`,
    §4.3). Dans ce cas, note-le, car les fenêtres natives de Windows (« Enregistrer sous », « remplacer ? ») y sont
    simulées.

## 2. Phase 0 — Prérequis et préparation

1. **Relève l'état du poste** :
   - édition et version de Windows (`Get-ComputerInfo`), langue d'affichage, processeur, mémoire, espace libre
     sur `C:` ;
   - présence d'un micro (Paramètres → Système → Son → Entrée) ;
   - versions de Microsoft Word, Excel et PowerPoint, ou de LibreOffice ; présence de Microsoft Edge ;
   - si le dossier Documents est redirigé vers OneDrive.
2. **Vérifie Node.js 24 LTS** (`node -v`), npm (`npm -v`) et Git (`git --version`). S'ils manquent, **demande au
   propriétaire** l'autorisation de les installer (https://nodejs.org et https://git-scm.com).
   **JDK 21 : facultatif, recommandé pour éprouver le lecteur Access** (`.mdb`, `.accdb`). Relève s'il est présent
   (`java -XshowSettings:properties -version`, lignes `java.version` et `java.home` ; un `javac.exe` doit exister dans
   `<java.home>\bin`). Sans JDK 21, la recette n'est pas bloquée : le rapport écrit « Composant Access non préparé (JDK 21
   introuvable) : essais Access non exécutés », ces essais s'ignorent avec motif et la case `formats:accdb:import` de la matrice
   des formats est « non éprouvée sur ce poste ». Ce n'est ni un succès ni un échec : note-le comme **non éprouvé**. Pour
   l'éprouver, **demande au propriétaire** l'autorisation d'installer un JDK 21 (Eclipse Temurin, Microsoft Build of OpenJDK…)
   ou désigne un JDK déjà présent par `PROJECT_OS_BUILD_JAVA` (chemin de son `java.exe`). La recette n'installe jamais Java.
3. **Vérifie l’isolation du compte Windows ou de la VM.**
   - La recette installe et désinstalle dans ce compte, y compris son registre et ses dossiers connus. Il doit être réservé aux données fictives et supprimable après collecte des preuves.
   - Ne remplace aucune installation du propriétaire. Si le compte contient une installation ou des données personnelles, arrête cette phase et prépare un compte jetable/une VM ; les variables d’environnement ne remplacent pas cette isolation.
4. **Crée le dossier de travail** `%USERPROFILE%\ProjectOS-recette\<AAAA-MM-JJ>\`, appelé `TRAVAIL` ensuite, avec
   les sous-dossiers `depot`, `A`, `B`, `fichiers`, `captures`, `journaux`, `rapport`. `A` et `B` contiennent les fichiers fictifs de deux comptes Windows jetables ou VM distinctes ; `B` sert au travail à deux postes (N5 à N7).
5. **Récupère le code et note la révision.**
   - `git clone https://github.com/remisdubois18-droid/project-os-desktop.git TRAVAIL\depot`, puis
     `git checkout --detach <SHA-complet-du-candidat>`. Le SHA et la branche candidate sont fournis explicitement pour cette campagne, sans valeur par défaut historique.
   - Note le commit exact (`git rev-parse HEAD`) : c'est la **révision vérifiée**, à citer partout.
   - Vérifie que `package.json` porte `"version": "0.8.0"` ou plus récent.
   - Si le dépôt est déjà cloné ailleurs sur le PC, ne t'en sers pas : clone à neuf.
6. **Lance le binaire installé depuis chaque compte jetable ou VM.**
   Ne réutilise pas les anciens lanceurs `PROJECT_OS_*` pour le binaire installé. Les deux postes A et B sont deux comptes Windows/VM distincts, dont les dossiers et espaces sont exclusivement fictifs. Vérifie à l’accueil les chemins proposés, puis crée les espaces sous le dossier de recette de ce compte.
   Les profils temporaires du harnais Playwright organisent les tests à l’intérieur de cet environnement jetable ; ils ne constituent pas à eux seuls une frontière de sécurité du compte Windows. Les scripts PowerShell sont en UTF-8 avec BOM pour Windows PowerShell 5.1.

## 3. Phase 1 — Vérification automatisée complète (« option B »)

Dans `TRAVAIL\depot` :

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1 -CompteJetable -RevisionAttendue <SHA-complet-du-candidat>
```

Le script enchaîne :
- lecteur Access facultatif : préparé si un JDK 21 est trouvé (ses essais deviennent alors exigés), sinon signalé au rapport
  comme non préparé, sans arrêter la recette ; une préparation en échec n'arrête pas la recette mais la déclare incomplète
  (`docs/formats/COMPOSANTS_FACULTATIFS.md`) ;
- installation des dépendances (`npm ci`) ;
- contrôle des types et frontières d'architecture ;
- tests unitaires et d'intégration ;
- parcours de bout en bout (e2e) sur les sources ;
- récupération des modèles du moteur de transcription local (empreintes épinglées), prérequis de l'installateur ;
- construction de l'installateur `release\Project-OS-Setup-0.8.0.exe` ;
- **installation silencieuse** dans le profil de l'utilisateur ;
- parcours e2e sur **l'application installée**.

Il s'arrête à la première erreur (sauf à l'étape Access, facultative) et écrit `verification-windows.txt`.

**À relever et à copier** :
- SHA Git complet, version, SHA-256 de l’installateur et du `app.asar` construit/installé (identiques pour ces deux derniers) ;
- `verification-windows.txt` et toute la sortie de la console, copiés dans `TRAVAIL\journaux\` ;
- nombre de tests réussis, ignorés et échoués ;
- nombre de parcours e2e réussis, ignorés et échoués, sur les sources et sur l'application installée ;
- ligne « Lecteur Access » ou « Composant Access » du résumé (préparé et exigé, non préparé faute de JDK 21, ou préparation en
  échec) ; sans JDK 21, les essais Access ignorés avec motif sont **non éprouvés**, jamais réussis ;
- durée de chaque étape ;
- taille et **empreinte SHA-256** de l'installateur (`Get-FileHash -Algorithm SHA256`).

**En cas d'échec** :
- recopie l'erreur exacte : nom du test, message, extrait de pile ;
- relance **une seule fois le fichier en échec seul** (`npx vitest run <fichier>` ou
  `node scripts/run-e2e.mjs <nom>`), pour distinguer un échec constant d'un échec intermittent ;
- puis applique la règle 5 du §1 si une correction locale est justifiée, et relance le script complet ;
- le rapport donne les deux résultats.

**Échecs déjà soupçonnés sous Windows.** Ce sont des hypothèses, à confirmer ou infirmer, et à classer avec leur
message exact :
- `connectors-mail.spec.ts` et `recordings-micro.spec.ts` attendent un refus « coffre indisponible », écrit pour
  Linux ; sous Windows, le coffre existe ;
- `team-setup.spec.ts` attend « … ce poste n’est pas inscrit … » après « Rejoindre » ; sous Windows, l'inscription
  peut réussir ;
- `documents-pdf.spec.ts` emploie sous Windows un faux convertisseur `soffice.cmd` (depuis MC33), lancé par le vrai
  `cmd.exe` : jamais essayé sous Windows ;
- `hosting.spec.ts` attend que le verrou `point-admin.lock` soit retiré en 10 s ;
- essais du chantier L (formats) : rendus tenables sous Windows au moment C MC38 (L `4583659`, revue
  `…-MC38-L.md`, simulé sous Linux, jamais lancé sous Windows) — vrai lancement sur la plateforme du poste
  (`formats-converter-windows.test.ts`), dossier temporaire redirigé aussi par `TEMP` et `TMP`
  (`formats-conversion`, `formats-pieces`, `formats-pdf`), modes POSIX et liens symboliques sous garde de plateforme ;
  à confirmer ;
- `formats-matrix.test.ts` : quatre fichiers du corpus (`.rtf`, `.xml`) seraient extraits en CRLF par Git pour
  Windows ; attribut `eol=lf` ajouté au `.gitattributes` au moment C MC38 (MC38-L-1) : si l'essai échoue encore sur ces
  fichiers, relève `git ls-files --eol tests/fixtures/formats` ;
- `formats-libreoffice.test.ts` : essais réels limités à Linux depuis le moment C MC39 (L `922a77b`) ; sous Windows,
  **25 essais ignorés avec leur raison sont attendus** (ce n'est pas un échec) ; depuis L `72aa305` (moment C MC40,
  MC39-L-2 levé), aucun `soffice.exe` n'est lancé au chargement du fichier, et le dernier essai vérifie hors Linux que
  rien n'a été lancé ;
- `hosting-certificat.test.ts` (chantier O) et `sync-epinglage.test.ts` (chantier K) : essais sur un point HTTPS réel à
  certificat autosigné, **sautés sous Windows** par une garde de plateforme (raison écrite dans chaque fichier : `sh`,
  `generer-certificat.sh` et `localhost` jamais essayés sous Windows) ; **6 essais ignorés avec leur raison sont
  attendus** (1 d'O, 5 de K ; ce n'est pas un échec) ; l'épinglage du certificat du point reste donc non vérifié sous
  Windows (moment C MC45, MC45-O-3) ;
- liens symboliques ou modes POSIX sans garde de plateforme (non analysés) : `check-package.test.ts`,
  `save-dialog-export-target.test.ts`, `hosting-archive.test.ts`, `point-package.test.ts`.

Ces écarts sont des **renseignements utiles**, pas des fautes de ta part. Si l'un d'eux arrête le script avant la
construction de l'installateur, relance avec `-SansInstallateur` pour finir les sources, puis construis et installe
à la main (`npm run dist:win`, puis `release\Project-OS-Setup-0.8.0.exe /S`), et lance les e2e sur l'application
installée (§4 du fichier d'outils).

## 4. Phase 2 — Essais complémentaires automatisés

1. **Suite de qualité** (essais hors vérification habituelle, dont deux instances de l'application et un point de
   synchronisation local) :
   ```powershell
   node scripts/build.mjs
   node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts
   ```
   - Relève chaque fichier réussi, échoué ou ignoré, avec son message.
   - Sous Linux, plusieurs de ces essais sont ignorés faute de coffre. Sous Windows, ils doivent s'exécuter :
     `equipe-deux-instances`, `roles-projet-equipe`, `point-sur-ce-poste`, `propositions-deux-postes`. Dis lesquels
     sont encore ignorés, et pourquoi.
2. **Mesure du portefeuille sur de gros espaces** (écarts EC-19 et RW-R-2) :
   ```powershell
   $env:PORTFOLIO_BENCH = "1"; $env:PORTFOLIO_BENCH_SIZES = "5x100,12x250,30x400,60x500"
   npx vitest run tests/integration/portfolio-bench.test.ts -t "RW-R-2" --disableConsoleIntercept --silent=false
   Remove-Item Env:PORTFOLIO_BENCH, Env:PORTFOLIO_BENCH_SIZES
   ```
   - Sans `--disableConsoleIntercept --silent=false`, Vitest 5 n'affiche pas les tableaux.
   - Recopie le tableau de chaque taille, avec ses deux colonnes : « après modification » (premier calcul après une vraie
     écriture) et « répété ».
     Le seuil de référence est de 200 ms : dis quels appels le dépassent, et à partir de quelle taille.
   - N'emploie plus `portfolio-perf.test.ts` comme référence : ses médianes viennent du cache rempli par l'échauffement
     (recette du 2026-10-04, RW-R-2). Les anciennes valeurs Linux (229 ms et 537 ms) ne sont pas comparables.
3. **Contenu installé** : relève la taille totale de `%LOCALAPPDATA%\Programs\Project OS\`, la présence de
   `resources\app.asar`, et l'absence de tout dossier `tests`.
4. **Nombre de mises à jour de structure attendu** (sert aux étapes H1 à H7) : dans `TRAVAIL\depot`, compte les
   migrations ajoutées depuis la 0.7.0 du 2026-09-30 :
   ```powershell
   $a = git grep -h -oE "id: '[a-z]+\.[0-9]{4}_[a-z0-9_]+'" 95d065a -- 'src/*.ts' | Sort-Object -Unique
   $b = git grep -h -oE "id: '[a-z]+\.[0-9]{4}_[a-z0-9_]+'" HEAD -- 'src/*.ts' | Sort-Object -Unique
   $nouvelles = $b | Where-Object { $a -notcontains $_ }; $nouvelles.Count; $nouvelles
   ```
   Note ce nombre `N07` et la liste. À la révision `32639d5`, `N07` = 13 (de `core.0009_project_roles` à
   `hosting.0001_point_du_poste`). Le nombre augmente si des chantiers ajoutent des migrations ; le tien fait foi
   pour ta révision.
5. **Durée des deux essais de charge des extensions à code** (écart RW-N-1 du 2026-10-04) :
   ```powershell
   npx vitest run tests/integration/extensions-code.test.ts tests/integration/extensions-writes.test.ts --reporter=verbose
   ```
   - Relève la durée des essais « limite d'appels » et « épuisement », lue dans la sortie verbeuse ou dans les lignes
     qui commencent par `RW-N-1` (chacune donne la durée en millisecondes, le délai appliqué et la plateforme).
   - Le délai de ces deux essais est de 120 s sous Windows. Au-delà d'environ 60 s, signale-le.
   - Le dépassement du 2026-10-04 s'était produit dans la suite complète, avec plusieurs processus en parallèle : dis si
     ces deux essais ont réussi à la phase 1. Si le temps le permet, relance la suite complète avec
     `npx vitest run --reporter=verbose` et relève leurs deux durées.

## 5. Phase 3 — Parcours sur l'application installée

Profil A (le binaire installé depuis le compte jetable A) sauf mention contraire. Outils d'automatisation (Word, Excel et PowerPoint par COM,
captures, micro, squelette Playwright) : `docs/RECETTE_WINDOWS_OUTILS.md`. Préfère toujours l'interface réelle ;
l'automatisation d'Office sert à **créer** les fichiers d'essai et à donner des **indices**, jamais la preuve finale
d'une ouverture « sans réparation » (le propriétaire tranche, `HUMAIN`).

### A. Installation et parcours de base (UC-01, UC-02, UC-04, UC-05, UC-10, UC-37)

| # | Action | Résultat attendu |
|---|---|---|
| A1 | Lancer une fois l'installateur **à la main** : `release\Project-OS-Setup-0.8.0.exe` (sans `/S`) | Pages de l'installateur NSIS ; choisir « Juste pour moi » (sans droits administrateur) ; installation dans `%LOCALAPPDATA%\Programs\Project OS\`. Note : un fichier construit sur ce PC n'a pas la marque « venant d'Internet », donc SmartScreen ne se montre pas ; c'est normal, à noter `NON FAIT` pour SmartScreen |
| A2 | Menu Démarrer : chercher « Project OS » ; propriétés du raccourci | Raccourci présent, cible `%LOCALAPPDATA%\Programs\Project OS\Project OS.exe` |
| A3 | le binaire installé depuis le compte jetable A ; menu « Aide » → « À propos de Project OS » | Écran « Créer un espace de travail », aucune connexion demandée ; « Project OS 0.8.0 » ; pied de page de l'accueil « Project OS 0.8.0 · fonctionne hors ligne · nom de produit provisoire » ; l'accueil propose aussi « Autres façons de commencer » avec « Rejoindre une équipe depuis ce poste » : ne pas l'utiliser ici (N1) |
| A4 | Créer l'espace « Recette 0.8 » (dossier proposé dans `TRAVAIL\A\espaces`) | Menu latéral « Espace : Recette 0.8 » |
| A5 | « Nouveau projet » → « Méthode simple » → Continuer → « Nom du projet » = « Essai » → « Créer le projet » | Badge « Méthode simple · v1.3.0 » |
| A6 | « + Action » → titre « Première action », échéance = aujourd'hui → Créer ; onglet Kanban : glisser A-1 vers « En cours » | A-1 dans « En cours » |
| A7 | Fermer complètement l'application puis la relancer par le binaire installé depuis le compte jetable A | Espace « Recette 0.8 » rouvert ; A-1 toujours « En cours » ; onglet Historique : création et passage avec le nom saisi |

### B. Document réel dans Word (UC-23 à UC-28)

Fichiers d'essai à créer dans `TRAVAIL\fichiers` (par COM ou à la main) : voir le fichier d'outils, §4.4.

| # | Action | Résultat attendu |
|---|---|---|
| B1 | Menu « Méthodes » → « Importer un pack… » (celui du menu « Méthodes ») → `TRAVAIL\depot\docs\exemples\exemple-methode-documentaire.json` → Importer | « Méthode simple — exemple documentaire » v1.0.0 au catalogue (exemple non validé) |
| B2 | Word : document de deux lignes `Projet : {{projet}}` et `Rédacteur : {{redacteur}}`, enregistré `Modèle recette.docx` | Fichier enregistré |
| B3 | Menu « Modèles de documents » → « Importer un modèle… » → Parcourir… → `Modèle recette.docx` ; Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type de document = « Document » ; laisser la case « Retirer les métadonnées identifiantes… » telle qu'elle est ; Importer | Avertissement « Retirer les métadonnées ne rend pas le modèle anonyme… Relisez-le avant de le partager… » ; modèle « Modèle recette » : « 2 champs à remplir détectés. » ; métadonnées identifiantes (auteur…) signalées |
| B4 | « Donnée pour « projet » » = « Projet — Nom » ; « Donnée pour « redacteur » » = « Document — Rédacteur » ; « Enregistrer les correspondances » puis « Publier la version 1 » | « Publiée v1 » |
| B5 | « Nouveau projet » → « Méthode simple — exemple documentaire » → « Recette Word » → Créer ; onglet « Documents » → « Générer un document » → Générer | DOC-1, version 1 ; « Rédacteur » signalé comme valeur absente ; la version porte aussi « Aperçu du texte », « Aperçu fidèle (PDF) », « Exporter en PDF… » |
| B6 | « Ouvrir pour modifier » | **Word s'ouvre** sur le document : « Projet : Recette Word » et un marqueur surligné « [Valeur absente : Document — Rédacteur] » ; aucun message de réparation (indice automatisé + `HUMAIN`) |
| B7 | Dans Word, remplacer « Recette Word » par « Recette Word modifiée » (dans la zone du champ), enregistrer, **fermer Word**, revenir dans Project OS (sinon « Vérifier les fichiers modifiés ») | Version 2 « Modifiée hors application » ; écart « projet » présenté avec sa provenance, sans correction automatique |
| B8 | Variante : refaire B6–B7 en enregistrant **sans fermer Word**, puis « Vérifier les fichiers modifiés » | Soit une nouvelle version, soit « Vérification faite : aucune nouvelle version enregistrée. Une copie encore ouverte ou verrouillée dans l’éditeur du poste n’a pas pu être relue : fermez-la, puis relancez la vérification. » (copie verrouillée passée sans erreur depuis le 2026-10-16) : noter lequel |
| B9 | Fermer puis relancer l'application, rouvrir le projet, onglet Documents, DOC-1 | Versions conservées ; « Consulter la version 1 » l'ouvre dans Word en lecture seule |
| B10 | « Modèles de documents » → « Bibliothèque générique » → « Aperçu » de « Note (modèle générique) » → « Ajouter à mes modèles » | Notification « Modèle ajouté à l’espace : Note (modèle générique) (copie modifiable, sans association) » ; dans la fiche : « Sans rattachement » et « Bibliothèque générique (generique.note v1) » |
| B11 | Ce modèle : Méthode = « Méthode simple — exemple documentaire (1.0.0) », Type = « Document » → « Associer » ; relier `titre` → « Document — Titre », `projet` → « Projet — Nom », `reference` → « Document — Référence », `redacteur` → « Document — Rédacteur », `date` → « Date de génération », `objet` → « Document — Description », `contenu` → « Projet — Description » ; enregistrer, publier | « Publiée v1 » |
| B12 | « Recette Word » → générer avec ce modèle → « Ouvrir pour modifier » ; Word : Fichier → Informations | Word ouvre **sans message de réparation** ; aucun auteur ni société dans les propriétés (`HUMAIN` pour l'absence de réparation) |

### C. Connecteurs : agenda ICS et classeur Excel (UC-39)

| # | Action | Résultat attendu |
|---|---|---|
| C1 | Projet « Essai » : donner à A-1 une échéance dans la semaine ; « Connecteurs » → « Nouvelle connexion » → nom « Agenda essai » (« Emplacement du fichier » : « Sur ce poste »), « Agenda (ICS) », projet « Essai » → « Nouveau fichier… » → `TRAVAIL\fichiers\agenda-essai.ics` → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » | « Synchronisation de « Agenda essai » appliquée » ; fichier écrit ; synchronisation visible dans l'historique de la connexion |
| C2 | Ouvrir `agenda-essai.ics` avec Outlook ou l'application Calendrier (si présente) | L'échéance de A-1 apparaît en « journée entière » à la bonne date (`HUMAIN` si l'ouverture demande un compte) |
| C3 | Excel : classeur, feuille renommée « Suivi » ; ligne 1 `Référence`, `Titre`, `Statut`, `Calcul` (en gras) ; ligne 2 Titre « Première action », Statut « À faire », Calcul `=1+1` ; enregistrer `TRAVAIL\fichiers\suivi-essai.xlsx` | Classeur enregistré |
| C4 | « Nouvelle connexion » → « Classeur essai », « Tableur d’échange (CSV ou Excel) », projet « Essai » → « Fichier existant… » → `suivi-essai.xlsx` ; « Feuille synchronisée » = « Suivi » ; ne laisser cochés que « Titre » et « Statut » → créer → analyser → appliquer | L'analyse cite « feuille « Suivi » » et rappelle qu'une formule n'est jamais remplacée ; A-1 reconnue par son titre ; « Synchronisation de « Classeur essai » appliquée » |
| C5 | Ouvrir `suivi-essai.xlsx` dans Excel | **Aucun message de réparation** ; A2 = « A-1 » ; Statut = « En cours » ; formule conservée ; ligne 1 en gras |

### D. Coffre des secrets du poste (UC-40)

Aucune connexion réseau : on n'appuie jamais sur « Tester la connexion ». La clé saisie est fausse.

| # | Action | Résultat attendu |
|---|---|---|
| D1 | « Fournisseurs » → tableau « Assistants », ligne « OpenAI » → « Configurer… » → champs proposés → « Enregistrer le réglage » | Titre « Réglage : OpenAI » ; cadre « Clé du fournisseur (coffre du poste) » : « Aucune clé » et « Gardée dans le coffre de ce poste, jamais dans l’espace ni ses sauvegardes. » ; le champ « Nouvelle clé » est actif. **Écart grave** si le cadre dit « Le chiffrement des secrets n’est pas disponible sur ce poste… » |
| D2 | « Nouvelle clé » = `cle-essai-recette-0123456789` → « Enregistrer la clé » → « Fermer » | « Clé enregistrée » ; jamais réaffichée ; ligne « OpenAI » : « Clé » = « dans le coffre du poste », « État » = « Désactivée » |
| D3 | Fermer complètement, relancer, « Fournisseurs » | Toujours « dans le coffre du poste » ; « Régler » → « Clé enregistrée » |
| D4 | Ouvrir `TRAVAIL\A\userData\secrets.json` dans le Bloc-notes → chercher `cle-essai` | Introuvable (données chiffrées seulement) |
| D5 | « Régler » → « Effacer la clé » → « Fermer » → « Retirer » sur la ligne « OpenAI » | « Aucune clé » ; la connexion quitte la liste ou est marquée retirée : noter lequel |

### E. Micro réel et accord avant capture (UC-29, UC-30)

Dans « Recette 0.8 », projet « Essai ». Règle vérifiée : **rien n'est enregistré sans accord**, un indicateur est
visible pendant la capture, et on peut toujours arrêter. Tu peux faire toutes les actions. En revanche, **parler**,
**écouter** et juger l'**icône du micro** de Windows sont des tâches `HUMAIN`, sauf si le propriétaire est présent et
accepte de parler au micro pendant que tu pilotes. Indices automatisables : fichier d'outils, §4.5 (registre de
Windows, en-tête WebM, taille du fichier).

| # | Action | Résultat attendu |
|---|---|---|
| E1 | Onglet « Réunions » → « Planifier une réunion » → « Objet » = « Réunion enregistrée » → « Planifier » | R-1 ; panneau « Enregistrement » : « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » **inactif** ; icône du micro de Windows absente |
| E2 | Menu « Enregistrements » | « Aucune durée de conservation n’est réglée par défaut… » ; « Conservation — Audio des enregistrements » et « Conservation — Transcriptions » : « aucune (rien n’est supprimé) » |
| E3 | « Notice aux participants » : remplir « Finalité » (« Essai de recette »), « Responsable », « Destinataires (dont un moteur de transcription externe, s’il est utilisé) », « À qui s’adresser » → « Enregistrer la notice » | Aucun message d'erreur ; texte conservé |
| E4 | « Choisir une réunion » : « Projet » = « Essai », « Réunion » = « R-1 — Réunion enregistrée » | Notice affichée ; « Accorder l’enregistrement » inactif tant que la case n'est pas cochée |
| E5 | Cocher « Les participants ont reçu l’information ci-dessus » → « Accorder l’enregistrement » | « Enregistrement accordé le <date> par <nom> » |
| E6 | Projet « Essai » → « Réunions » → R-1 → « Démarrer l’enregistrement » ; parler une dizaine de secondes | « ● Enregistrement en cours — 00:10 — … Ko écrits », compteur qui avance ; icône du micro de Windows présente. Si « Micro indisponible ou refusé : … » : noter le message, **demander** au propriétaire d'autoriser les applications de bureau à utiliser le micro, puis recommencer |
| E7 | « Pause », 5 secondes | « ❚❚ Capture en pause (micro coupé) » ; compteur arrêté ; **noter** si l'icône du micro reste affichée |
| E8 | « Reprendre », parler 5 secondes → « Arrêter et conserver » | Indicateur et icône disparaissent ; fiche « capture-<date>.webm — … Ko — importé le … par <nom> » avec « Aucun moteur de transcription activé (section « Fournisseurs »). La transcription reste facultative. » ; fichier `…-capture-<date>.webm` sous `<espace>\files\recordings\<réunion>\` |
| E9 | Glisser le `.webm` dans Microsoft Edge et écouter | `HUMAIN` : la voix d'avant et d'après la pause, rien de la pause |
| E10 | « Démarrer l’enregistrement », 3 secondes → « Abandonner » | Aucune nouvelle fiche ; icône du micro disparue |
| E11 | « Démarrer l’enregistrement », 10 secondes ; Gestionnaire des tâches → Project OS (lancé par toi) → « Fin de tâche » ; relancer, revenir à R-1 | Bandeau « Capture interrompue le … : … Ko déjà écrits sur le disque. » avec « Conserver la partie enregistrée » et « Supprimer » ; le micro ne se rouvre pas seul ; « Conserver la partie enregistrée » → fiche « capture-…-partielle.webm » |
| E12 | « Enregistrements » → R-1 → « Retirer l’accord » ; revenir à R-1 | « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » inactif ; « Historique des accords (2) » : « enregistrement : accordé » et « enregistrement : retiré » ; fiches conservées |

### F. Formats Word, Excel, PowerPoint, LibreOffice et exports (UC-16, UC-23 à UC-28)

Dans « Recette 0.8 », après B1–B5. Pour chaque modèle : Méthode = « Méthode simple — exemple documentaire (1.0.0) »,
Type = « Document » ; « projet » → « Projet — Nom » ; « redacteur » → « Document — Rédacteur ».

| # | Action | Résultat attendu |
|---|---|---|
| F1 | Word → « Modèle Word (*.dotx) » enregistré dans `TRAVAIL\fichiers` : `Modèle recette dotx.dotx` ; l'importer, relier, publier | « 2 champs à remplir détectés. » ; « Publiée v1 » |
| F2 | « Recette Word » → générer avec « Modèle recette dotx (v1, Document) » → « Ouvrir pour modifier » | Word ouvre un **document `.docx`** (barre de titre), pas « Document1 » ; sans réparation ; « Projet : Recette Word » |
| F3 | Excel : A1 `Projet`, B1 `{{projet}}` ; A2 `Rédacteur`, B2 `{{redacteur}}` ; A3 `Calcul`, B3 `=1+1` ; colonne A en gras ; `Classeur recette.xlsx` ; importer, relier, publier | « 2 champs à remplir détectés. » ; « Publiée v1 » |
| F4 | Générer avec « Classeur recette (v1, Document) » → « Ouvrir pour modifier » | Excel sans réparation ; B1 = « Recette Word » ; B2 = « [Valeur absente : Document — Rédacteur] » (non surligné) ; B3 affiche 2 ; colonne A en gras |
| F5 | Excel : B1 → « Recette Word modifiée », enregistrer, fermer ; revenir | Nouvelle version « Modifiée hors application » avec l'écart « projet », **ou** un message disant que la relecture n'est pas possible : noter lequel |
| F6 | Facultatif : `.odt` (Word → « Texte OpenDocument ») ; importer, relier, publier, générer, ouvrir | Nombre d'emplacements affiché (Word peut couper un emplacement : noter) ; ouverture sans erreur (noter le logiciel) |
| F7 | Facultatif : PowerPoint, zone de texte `{{projet}}` → `Présentation recette.pptx` ; importer, relier « projet », publier, générer, ouvrir | « 1 champ à remplir détecté. » ; sans réparation ; « Recette Word » sur la diapositive |
| F8 | Facultatif : Word → « Texte mis en forme (RTF) » → `Modèle recette.rtf` ; importer, relier, générer, ouvrir | Ouverture sans erreur (`HUMAIN`) |
| F9 | Projet « Essai » → onglet « Actions » → « Exporter… » → « Classeur Excel (.xlsx) » → « Choisir l’emplacement et exporter » → `TRAVAIL\fichiers` ; ouvrir dans Excel | « Vue exportée : N lignes, 6 colonnes — <chemin> » ; Excel sans réparation ; en-têtes puis A-1 ; aucune formule |
| F10 | Même export en « Classeur ODF (.ods) » puis « Valeurs séparées par « ; » (.csv) » ; ouvrir par double-clic | `.ods` ouvert sans erreur ; `.csv` : une colonne par champ, accents corrects |
| F11 | Export `.xlsx` vers **le même fichier** qu'en F9 ; Windows demande s'il faut le remplacer → « Oui » | « Vue exportée : 1 ligne, 6 colonnes ; fichier existant remplacé — <chemin> » ; le fichier contient le nouvel export |
| F12 | Même export, le fichier étant **ouvert dans Excel** | « Le fichier de la vue n’a pas pu être écrit à cet emplacement. » (hypothèse) ; le fichier ouvert est intact : noter le message réel |
| F13 | Même export, fichier en lecture seule (Propriétés → Lecture seule) | « Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez. » |
| F14 | Export vers le dossier de l'espace, chemin tapé avec une autre casse (`…\RECETTE 0.8\vue.xlsx`) | « Le fichier de la vue exportée doit être situé(e) en dehors du dossier de l’espace ouvert. » |
| F15 | « Formats pris en charge » → filtre « Famille » = « Tableur » | Tableau en lecture seule ; lignes `.xlsx`, `.xltx`, `.ods`… avec leur état ; bloc « Convertisseur facultatif (export PDF, formats binaires anciens) » : noter son état (« disponible », « incomplet », « aucun ») |
| F16 | Sans LibreOffice : DOC-1 → « Exporter en PDF… » | « Export PDF : à faire sur ce poste, faute de convertisseur pour les textes. … » |
| F17 | Si LibreOffice est installé (ne l'installe **pas** sans l'accord du propriétaire) : « Détecter de nouveau » ; puis DOC-1 v1 → « Aperçu fidèle (PDF) », puis « Exporter en PDF… » | « Convertisseur : <LibreOffice …> détecté (<chemin>) ; conversion témoin réussie… » ; « Aperçu fidèle de la version 1 prêt (PDF produit par …), montré dans son dossier : <chemin> » ; « Version 1 exportée en PDF par … — <chemin> » ; aucun `soffice.exe` restant |
| F18 | « Aperçu du texte » d'une version | Fenêtre « Aperçu du texte — version 1 », « Texte seul (fidélité F1) : … » |
| F19 | Importer un modèle `.doc` (Word 97-2003) | Avec convertisseur : « Converti depuis « … » par … : relisez la mise en forme. » ; sans : « Import de « … » (format binaire ancien, par conversion) : à faire sur ce poste, … » |

### G. Import d'un projet déjà commencé (UC-06)

Accès : « Import » → « Importer un projet déjà commencé » → « Nouveau projet » → « Nom du nouveau projet » →
« Parcourir… » → « Type d’objet à importer » → « Analyser le fichier » → « Voir l’aperçu » → « Importer N lignes » (« Importer 1 ligne » à 1) →
« Import terminé : … ». Fichiers produits **par Office sur ce PC**, fictifs.

| # | Fichier | Résultat attendu |
|---|---|---|
| G1 | Excel → « CSV (séparateur : point-virgule) » avec accents | « Détecté : Windows-1252 » (hypothèse) et « Détecté : point-virgule » ; accents corrects dans l'aperçu |
| G2 | Excel → « CSV UTF-8 » | « Détecté : UTF-8 (avec BOM) » |
| G3 | Excel → « Texte Unicode » | « Détecté : UTF-16 (avec BOM) », séparateur « tabulation » |
| G4 | Classeur `.xlsx` à deux feuilles | Choix de la « Feuille du classeur » |
| G5 | Si MS Project est installé : XML de projet ; contact Outlook exporté en `.vcf` | Source « (XML de projet, table « Tâches ») » ; source « (contacts vCard) » |
| G6 | CSV de 5 001 lignes (fabriqué par script) | « Le fichier contient plus de 5 000 lignes : la limite est de 5 000 par import (…). » |
| G7 | Dossier de documents avec un `.docx` **ouvert dans Word** (fichier `~$…docx` présent) → onglet « Imports » du projet → « Importer des documents… » | Le fichier temporaire `~$` est écarté |

### H. Mise à jour d'un espace ancien (UC-02, UC-03 ; recommandé)

But : vérifier la mise à jour réelle d'un espace créé par la 0.7.0 du 2026-09-30, sans jamais toucher un espace du
propriétaire.

| # | Action | Résultat attendu |
|---|---|---|
| H0 | `git -C TRAVAIL\depot worktree add ..\ancien 95d065a` ; dans `TRAVAIL\ancien` : `npm ci`, `node scripts/build.mjs` ; lancer `npx electron .` avec `PROJECT_OS_USER_DATA=TRAVAIL\ancien-profil` et `PROJECT_OS_WORKSPACES_DIR=TRAVAIL\ancien-espaces` ; créer l'espace « Ancien 0.7 », un projet « Essai », une action, une sauvegarde (« Sauvegarde et restauration » → « Créer une sauvegarde… » → `TRAVAIL\fichiers\ancien-0.7.posbackup`) ; « Changer d’espace » puis fermer | Espace créé par l'ancienne version ; si l'ancienne version ne se lance pas, `BLOQUÉ` avec l'erreur (et passe à la suite) |
| H1 | 0.8.0 installée, profil A : accueil → « Choisir le dossier d’un espace… » → `TRAVAIL\ancien-espaces\Ancien 0.7` | Fenêtre « Mise à jour de l’espace » (peut n'apparaître qu'un instant) : chemin, « Sauvegarde de sécurité avant mise à jour… », pourcentage, « Annuler l’ouverture » ; puis « <N07> évolutions de la structure des données » et « Mise à jour en cours : ne fermez pas l’application. » ; l'espace s'ouvre |
| H2 | Parcourir l'espace | Projet, action, historique présents |
| H3 | « Sauvegarde et restauration » → « Sauvegardes automatiques » ; Explorateur : `<espace>\files\backup\auto\` | Une ligne : « Version du logiciel » = « 0.8.0 » ; « Mises à jour prévues » = les `N07` identifiants de la phase 2 ; un fichier `avant-migration-<date>.posbackup` |
| H4 | « Vérifier » sur cette ligne | « Sauvegarde valide » ; « Compatible : <N07> mises à jour de structure seront appliquées à l’ouverture. » (« 1 mise à jour de structure sera appliquée à l’ouverture. » à 1) |
| H5 | Fermer, relancer | Espace rouvert **sans** nouvelle fenêtre de mise à jour |
| H6 | « Restaurer… » sur la sauvegarde automatique → « Comme copie », « Nom de la copie » = « Ancien (copie) » → « Restaurer » → « Ouvrir l’espace restauré » | « Espace restauré » ; à l'ouverture, de nouveau « Mise à jour de l’espace » ; « Journal » : « Restauration comme copie » |
| H7 | Ancienne version (`TRAVAIL\ancien`) : tenter d'ouvrir l'espace mis à jour | « Cet espace a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour pour l’ouvrir. » |

### I. Comptes, rôles, droits (UC-36)

Dans un espace neuf « Recette équipe » (profil A), avec un projet « Essai » (méthode simple). Ne pas passer
« Recette 0.8 » en équipe.

| # | Action | Résultat attendu |
|---|---|---|
| I1 | « Membres et rôles » | « Mode individuel » et « Contrôle local : il guide chaque membre et trace les refus, mais il ne protège pas contre une personne qui accède directement aux fichiers de l’espace. … » |
| I2 | « Passer en espace d’équipe… » → « Passer en équipe » | Titre « Espace d’équipe » ; barre latérale « Compte : <nom> » et « Changer de compte » ; onglets « Mes permissions », « Comptes », « Rôles », « Attributions », « Aperçu des permissions » |
| I3 | « Comptes » → « Nouveau compte » = « Bob » → « Créer le compte » ; idem « Lou » | Bob et Lou dans « Comptes » |
| I4 | « Rôles » → « Nouveau rôle… » → « Nom du rôle » = « Lecteur contributeur », « Partir de » = « Observateur — … » → « Créer le rôle » → « Capacité » = « Créer un objet » → « Ajouter la permission » → « Enregistrer le rôle » | Rôle listé avec « « Créer un objet » (items.create) » |
| I5 | « Attributions » : Bob, « Lecteur contributeur », « Portée » « Projet « Essai » » → « Attribuer » ; Lou : rôle « Responsable de projet » sur « Essai » | Lignes « … le projet « Essai » » |
| I6 | « Choisir mon compte » = Bob → « Utiliser ce compte » | « Compte courant : Bob » ; onglets d'administration masqués |
| I7 | Projet « Essai » → « + Action » → Créer ; puis « Nouveau projet » | Action créée ; projet refusé : « Opération refusée : le compte « Bob » n’a pas la permission « Créer un projet » (projects.create) sur … — … Demandez-la à une personne qui gère les droits de l’espace. » |
| I8 | Revenir à votre compte → « Aperçu des permissions » ; « Journal » | « Permissions effectives » ; « Règles et limites du contrôle des droits » ; journal : « Refus d’accès · Refus : « Créer un projet » (projects.create) » |
| I9 | « Quitter ce compte » | « Aucun compte choisi sur ce poste : les opérations sont refusées. » ; liste des projets vide |
| I10 | Choisir de nouveau votre compte ; fermer, relancer | Compte courant conservé |

### J. Point de synchronisation sur ce poste et mise en place de l'équipe (UC-42, lots C6 et C7)

Dans « Recette équipe » (profil A, votre compte administrateur).

| # | Action | Résultat attendu |
|---|---|---|
| J1 | Menu « Point sur ce poste » | Titre « Point de synchronisation sur ce poste » ; « État du point : aucun point sur ce poste » suivi de « (testé (tests automatisés du dépôt) ; Windows et installation chez un exploitant : non vérifiés) » |
| J2 | « Dossier du point » = `TRAVAIL\Point d’essai`, « Joignable depuis » = « ce poste seulement (essais) », « Port » vide → « Créer et démarrer le point » | Cadre « Jeton d’amorçage du point » affiché une fois ; « J’ai noté le jeton » ; « Adresse à configurer sur les postes » = `http://127.0.0.1:<port>`, « Chiffrement » = « aucun (ce poste seulement) », « Jeton d’amorçage » = « dans le coffre de ce poste » ; état « en marche » ; aucune invite du pare-feu (sinon capture, et « Annuler » : W12) |
| J3 | « Arrêter le point » ; « Archive à créer » = `TRAVAIL\fichiers\point.zip` → « Sauvegarder » | État « arrêté » ; « Dossier du point sauvegardé (N fichiers). » |
| J4 | Fermer l'application ; Gestionnaire des tâches | Aucun processus « Project OS » restant ; `point-admin.lock` retiré du dossier du point en quelques secondes |
| J5 | Relancer ; « Point sur ce poste » → « Démarrer le point » | « arrêté » au retour (aucun démarrage automatique), puis « en marche » à la **même adresse**, sans renouveler le jeton (relu dans le coffre) |
| J6 | Gestionnaire des tâches : « Fin de tâche » sur le **processus du point** (enfant de Project OS) | « arrêté sur une erreur » avec un bandeau d'erreur ; redémarrage possible |
| J7 | « Restaurer un dossier de point » : archive de J3 vers un dossier vide → « Restaurer » | « Dossier du point restauré (N fichiers). » |
| J8 | Menu « Mise en place de l’équipe » → « Faire de cet espace un espace d’équipe » : étape 1 « Sauvegarder l’espace maintenant… » | « Sauvegarde créée et vérifiée : <chemin> » |
| J9 | Étape 3 : « Adresse du point » = adresse de J2, profil « Sur un poste de l’équipe » → « Enregistrer l’adresse du point » | « Adresse enregistrée : <url> (…) » |
| J10 | Étape 4 : « Émettre le jeton… » pour Lou → « Copier le jeton » | Fenêtre « Jeton du compte Lou », « Ce jeton n’est affiché qu’une seule fois … » ; « Jeton copié : il sera effacé du presse-papiers dans 60 s, à la fermeture de cette fenêtre ou de l’application, s’il s’y trouve encore. » ; garde le jeton dans `TRAVAIL\jetons.txt` pour N5 (fichier de travail, à supprimer à la fin) |
| J11 | « J’ai remis le jeton » | « Le jeton copié a été effacé du presse-papiers. » ou « Le presse-papiers ne contenait plus le jeton copié : rien n’a été effacé. » ; `HUMAIN` : Win+V, l'historique du presse-papiers garde-t-il le jeton ? |
| J12 | Émettre un jeton pour Bob, puis « Révoquer… » → « Révoquer le jeton » | « Jeton de Bob révoqué : le point refuse désormais ce jeton. … » |
| J13 | Étape 5 : « Jeton du compte de ce poste » = jeton de **votre** compte (émis à l'étape 4) → « Enregistrer le jeton sur ce poste » → « Inscrire ce poste au point » | Champ **actif** (sous Linux de test il est désactivé faute de coffre) ; « Jeton : jeton enregistré sur ce poste. Inscription : poste inscrit. » |
| J14 | Lire la note de limite | « Limite de cette version : les entités du noyau et les droits de l’équipe sont synchronisés ; les fichiers (documents, pièces jointes, enregistrements) ne le sont pas encore. … » |

### K. Travail à deux postes : comptes Windows jetables ou VM A et B (UC-42 : N1, N5, N6, N7)

Prérequis : J terminé, point **en marche** sur A. Lance le binaire installé dans le second compte Windows jetable ou la VM B, en même temps que A. Vérifie que chaque session utilise ses propres réglages et espaces fictifs. Si ces deux environnements ne sont pas disponibles, note `BLOQUÉ` ; un lanceur qui change seulement PROJECT_OS_* ne les remplace pas.

| # | Où | Action | Résultat attendu |
|---|---|---|---|
| K1 | B (accueil) | « Rejoindre une équipe depuis ce poste » : cliquer d’abord « Rejoindre une équipe… » (le formulaire est replié à l’accueil) ; puis tout vide → « Rejoindre l’équipe » | « Paramètres refusés » : « Jeton : au moins 24 caractères, tel qu’il a été remis. » et « Dossier où placer l’espace rejoint : obligatoire. » |
| K2 | B | Adresse `http://serveur.exemple`, jeton de 24 caractères, dossier quelconque | « HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (http seulement vers localhost, 127.x.x.x ou [::1]). » |
| K3 | B | Adresse `http://127.0.0.1:9` | « Point injoignable : … » |
| K4 | B | Jeton révoqué de Bob (J12) | « Le point refuse de fournir son état (HTTP …). » |
| K5 | B | Adresse de J2, profil « Sur un poste de l’équipe », jeton de Lou, dossier `TRAVAIL\B\espaces\Équipe recette` → « Rejoindre l’équipe » | « Téléchargement de l’espace… » puis espace ouvert ; **noter** s'il apparaît « … ce poste n’est pas inscrit … » (attendu sous Linux sans coffre, pas forcément sous Windows) |
| K6 | B | Barre latérale → « Membres et rôles » → « Choisir mon compte » = Lou → « Utiliser ce compte » ; « Point de synchronisation » | « poste inscrit depuis le … » et « jeton enregistré sur ce poste pour cette adresse » (sinon inscrire depuis cet écran avec le jeton de Lou) |
| K7 | A | Créer A-1 dans « Essai » → « Point de synchronisation » → « Synchroniser maintenant » | « N opérations envoyées, 0 refusée par le point, 0 reçue et appliquée. » (« 1 opération envoyée » à 1) |
| K8 | B | « Synchroniser maintenant » | « … N reçues et appliquées. » (« 1 reçue et appliquée » à 1) ; A-1 visible dans « Essai » sous la même référence |
| K9 | B puis A | B modifie A-1 ; B puis A synchronisent | Modification reçue sur A ; historique signé « Lou » |
| K10 | A puis B | A : réunion R-1 et un document dans « Essai » ; synchroniser des deux côtés | **Limites attendues** : réunion absente sur B ; fichier du document absent sur B (non synchronisés dans cette version) |
| K11 | A, B | A et B modifient le titre de A-1 sans synchroniser ; A synchronise, puis B | Sur B : « Conflits de synchronisation », carte « même champ modifié sur deux postes », « Valeurs en conflit » |
| K12 | B | Choisir « Garder celle du point » (ou « Garder la mienne », « Saisir… ») puis synchroniser les deux | Titre identique sur A et B ; les deux valeurs dans l'historique |
| K13 | A puis B | A : « Arrêter le point » ; B : synchroniser, créer une action ; A : « Démarrer le point » ; B : synchroniser | Refus pendant l'arrêt (« Point injoignable : … ») ; rien de perdu ; l'action de B part au redémarrage |
| K14 | B (Lou) | « Point de synchronisation » | Cadres « Point déménagé à une nouvelle adresse » et « Sortie de ce poste de l’équipe » avec « Réservé aux comptes qui ont la permission « … » : le compte utilisé ici ne l’a pas. … » |
| K15 | B | Choisir votre compte administrateur sur B (s'il existe sur ce poste ; sinon `NON FAIT`) → « Faire quitter l’équipe à ce poste… » → « Quitter l’équipe » | Liste des conséquences avant ; puis « Ce poste a quitté l’équipe : … ; N opérations non envoyées gardées ici, présentées au journal (« 1 opération non envoyée gardée ici, présentée au journal » à 1). » |

Après K : arrête le point (A), ferme A et B. Supprime `TRAVAIL\jetons.txt`.

### L. Extensions qui exécutent du code : refus attendu sous Windows (UC-38)

Fabrique `TRAVAIL\fichiers\lecture.posext` avec l'aide d'essai du dépôt (fichier d'outils, §4.3, squelette W3 :
`buildCodeExtension` et `publisherKey` de `tests/fixtures/extensions/builder.ts`). Si tu ne peux pas, `NON FAIT`.

| # | Action | Résultat attendu |
|---|---|---|
| L1 | « Extensions » → « Installer une extension… » → « Parcourir… » → `lecture.posext` | « Rapport d’inspection » : « Signée par « Éditeur de démonstration » », « Code : un fichier (code/main.js) » |
| L2 | Accorder « Lire des données », choisir la portée → « Installer l’extension » | Installée ; accord marqué « Accord de l’espace » : dans un espace individuel, seuls les accords de l’espace existent (« Propre à ce poste » n’apparaît que sur un poste inscrit à un point ; attente corrigée le 2026-10-05) |
| L3 | Lire la région « Exécution isolée » | « **Aucun environnement isolé vérifié sur ce poste :** Windows : l’isolation des extensions à code n’est pas encore vérifiée par la recette Windows (lot X4) ; leur exécution n’y est pas activée, le code de l’extension n’est pas exécuté, aucun repli. Les extensions de contenu restent utilisables. » |
| L4 | « Exécuter » | « Échec explicite : Exécution impossible : Windows : l’isolation … » ; « Activité » : « Refusée : aucun environnement isolé vérifié ». **Écart grave** si le code s'exécute |
| L5 | Installer une extension **de contenu** (guide `docs/guide/11-extensions.md`) | Installation normale |

### M. Portefeuille, phases, références, historique (UC-09, UC-19, UC-21, UC-37)

| # | Action | Résultat attendu |
|---|---|---|
| M1 | Projet « Recette Word » → « Dépendances » → dépendance vers une action d'« Essai » → « Exporter le graphe (.vsdx)… » | Nom proposé « Dépendances Recette Word.vsdx » ; « Graphe exporté : N éléments, M dépendances — <chemin> » (singulier à 1) ; ouverture dans Visio ou LibreOffice Draw : `HUMAIN` |
| M2 | « Portefeuille » → « Dépendances » → même bouton | Nom « Dépendances du portefeuille.vsdx » |
| M3 | Projet amont → « Historique » | « Dépendance entrante » : « Un élément <…> dépend désormais de <…> » |
| M4 | « Méthodes » → copier « Méthode par phases » → brouillon → onglet « Phases » → rôles « Chef de projet » et « Sponsor » (« Ajouter le rôle ») ; « Rôle pilote de la phase 1 » = Chef de projet, « Rôle décideur du jalon de la phase 1 » = Sponsor ; enregistrer, publier | Version publiée |
| M5 | Projet sur cette méthode → « Phases et jalons » → « Rôles du projet » → « Personne du rôle « Sponsor » » = « Dominique Durand » → « Enregistrer » | « Rôle « Sponsor » attribué à Dominique Durand » ; « Décideur attendu du jalon : Sponsor (Dominique Durand) … » ; « Pilote : Chef de projet (non attribué). » |
| M6 | « Journal » → « Exporter en CSV… » ; ouvrir dans Excel | Colonne « Action » : libellés lisibles (« Reprise de l’espace », « Restauration comme copie », « Clé enregistrée », « Capture démarrée »…) ; dernière colonne « Code de l’action » : codes internes (`key_set`…), attendus là depuis EC-59 ; accents corrects ; séparateur « ; » |

### N. Sections d'aperçu

| # | Action | Résultat attendu |
|---|---|---|
| N-a | « Recette 0.8 » : menu « Point de synchronisation » | « Point de synchronisation de l’équipe » ; « Espace individuel : rien n’est activé (aucun point de synchronisation ; passage en équipe dans « Membres et rôles »). » ; ligne « État : testé sur serveur simulé : … » (normal pour un espace individuel) |
| N-b | « Fournisseurs » → cadre « Transcription » | « Transcription locale (moteur à choisir) » à l'état « conçu », sans bouton ; « Le moteur local n’est pas encore disponible : une évaluation des candidats est en cours … aucun n’est choisi à ce jour. » |
| N-c | « Packs d’éléments » | Boutons « Importer un pack… » et « Créer un pack… » |
| N-d | « Connecteurs » → « Messagerie » → « Nouveau compte de messagerie » (serveur fictif `imap.exemple.invalid`) → « Créer le compte » → « Mot de passe (d’application) » = `faux-mot-de-passe` → « Enregistrer dans le coffre » ; **ne pas cliquer « Tester »** | Badge « Mot de passe enregistré » (coffre disponible sous Windows) : noter le texte exact |

## 6. Phase 4 — Points propres à Windows

Toujours dans les comptes Windows jetables ou VM dédiées.

| # | Action | Résultat attendu |
|---|---|---|
| W1 | Espace « Essai accentué été » dans `TRAVAIL\A\espaces\Dossier avec espaces et accents éèà` ; projet + action ; fermer, relancer | Rouvert, données présentes |
| W2 | Espace dont le chemin complet dépasse 200 caractères ; un document au titre long → « Ouvrir pour modifier » | Fonctionne, ou message clair ; jamais de plantage ni de perte : noter le comportement exact (Word compris) |
| W3 | Créer un espace nommé « CON » (puis « Aux ») | Noter le message ou le comportement exact (aucun traitement des noms réservés n'est prévu pour ce cas) |
| W4 | Restaurer une sauvegarde contenant un fichier `nul.txt` (fabriquée comme dans `tests/integration/backup.test.ts`, voir le fichier d'outils) | « Cette sauvegarde contient un fichier dont le nom est réservé par Windows (…) : elle ne peut pas être restaurée sur ce poste. Rien n’a été modifié. … » |
| W5 | Si Documents est synchronisé par OneDrive : espace sous `Documents\ProjectOS-recette-onedrive` (à supprimer à la fin) | Noter tout avertissement, verrou ou fichier en conflit |
| W6 | Double-clic rapide deux fois sur le binaire installé depuis le compte jetable A | Une seule fenêtre, ou message clair ; jamais deux écritures concurrentes |
| W7 | « Fin de tâche » sur Project OS (lancé par toi) pendant qu'un espace est ouvert ; relancer | Espace rouvert ; reprise guidée s'il est question de verrou ; rien de perdu de ce qui était enregistré |
| W8 | Mise en veille 1 minute, application ouverte, puis réveil | Utilisable, aucune erreur |
| W9 | Désinstaller (Paramètres → Applications → Project OS) ; vérifier que `TRAVAIL\A\espaces` est intact ; réinstaller `release\Project-OS-Setup-0.8.0.exe` ; rouvrir | Espaces jamais supprimés ; tout se rouvre |
| W10 | Mise à l'échelle 150 % (seulement si le propriétaire l'accepte) ; trois écrans | Textes lisibles, rien de coupé (captures) |
| W11 | `%APPDATA%\Project OS` **n'a pas été créé ni modifié** par ta recette (compare avec la phase 0) | Isolation tenue |
| W12 | Invite du pare-feu Windows pendant J ou K | Capture ; ne réponds pas à la place du propriétaire : « Annuler » pour un point sur `127.0.0.1`, et note si l'essai réussit quand même |
| W13 | Lecteur réseau (si disponible) : espace dans un dossier du lecteur | Bandeau « Espace rangé dans un dossier réseau. Il s'utilise par une seule personne à la fois… » |

**Hors portée de cette recette (deux PC)** : l'accès au point par le réseau en HTTPS. Avec un certificat autosigné, il
est probablement refusé dans cette version, faute d'épinglage. Ne le teste que si le propriétaire fournit un second PC,
et suis alors `docs/exploitation/POINT_SYNCHRONISATION.md` §6.

## 7. Ce qui reste au propriétaire (à lui remettre en fin de mission)

La liste, avec des consignes exactes pas à pas, de tout ce que tu as classé `HUMAIN`, au moins :
- écouter l'enregistrement fait avec le **vrai micro** (E9), et dire si l'icône du micro reste affichée en pause (E7) ;
- regarder les documents générés dans Word, Excel et PowerPoint : absence de réparation et mise en forme (B6, B12,
  C5, F2, F4, F7, F8) ;
- l'historique du presse-papiers (J11) ;
- répondre à l'invite du pare-feu s'il veut le travail en équipe sur son réseau (W12) ;
- son jugement d'ensemble : l'application lui convient-elle pour l'usage prévu ? C'est lui qui valide, pas toi.

## 8. Rapport et publication

1. **Écris le rapport** `TRAVAIL\rapport\<AAAA-MM-JJ>-<révision>-recette-agent.md` :
   - **en-tête** :
     - date et heure de début et de fin, révision vérifiée, poste (phase 0) ;
     - version affichée (« À propos ») et empreinte de l'installateur ;
     - valeur de `N07` ;
     - corrections locales éventuelles, avec le fichier `.patch` ;
   - **résumé** :
     - nombre d'étapes `OK`, `ÉCART`, `BLOQUÉ`, `HUMAIN` et `NON FAIT`, par phase ;
     - les écarts les plus graves d'abord : perte ou altération de données, plantage, refus d'accès qui n'a pas lieu,
       code d'extension exécuté, secret en clair ;
   - **un tableau par section** : n°, action faite, attendu, observé (texte exact), verdict, capture ;
   - **la liste du §7** ;
   - aucune conclusion du type « recette validée » : seulement des constats.
2. **Publie sur la branche `claude/recette-windows`, et seulement elle** :
   ```powershell
   $rap = Join-Path $env:TEMP 'pos-rapports'; if (Test-Path $rap) { Remove-Item -Recurse -Force $rap }
   git clone --branch claude/recette-windows https://github.com/remisdubois18-droid/project-os-desktop.git $rap
   ```
   - Copie dans `$rap\rapports\` : le rapport, `verification-windows.txt` (renommé
     `<date>-<révision>-option-b.txt`), les journaux utiles (5 Mo au plus) et le `.patch` éventuel.
   - Copie les captures dans `$rap\rapports\<date>-<révision>-captures\` (20 Mo au plus au total, réduites).
   - Mets à jour `$rap\DERNIER.txt` avec le résumé : révision, date, nombres par verdict, chemin du rapport.
   - Puis `git add -A`, `git commit -m "Recette Windows <date> sur <révision> : <résumé en une ligne>"` et
     `git push origin claude/recette-windows`.
   - Ne publie **jamais** l'installateur, ni aucun fichier de l'application, ni `jetons.txt`.
3. **Si la poussée échoue** (droits Git), ne force rien : donne au propriétaire le dossier `TRAVAIL\rapport` et
   dis-lui de le transmettre à la coordination.
4. **Message final au propriétaire**, en français simple :
   - ce qui a été vérifié ;
   - les écarts importants ;
   - ce qu'il lui reste à faire (§7) ;
   - où se trouve le rapport.

   Rappelle-lui de **ne pas rouvrir ses propres espaces** avec la 0.8.0 sans en avoir fait une sauvegarde.
5. **Ménage** :
   - laisse `TRAVAIL` en place (ce sont les preuves) ;
   - supprime le dossier OneDrive d'essai (W5) et `TRAVAIL\jetons.txt` ;
   - arrête le point de synchronisation s'il tourne ;
   - l'application reste installée.


## Correctif de recette du 2026-10-12

Les scripts nocturnes exigent désormais `-Branche` explicite et `-CompteJetable`. `-RevisionAttendue` permet de figer le SHA de la campagne. Ils refusent un clone sale et tout échec Git ; aucune sortie ancienne ne sert de preuve. `-PublierRapport` est facultatif et explicite ; sans lui les résultats restent locaux. L’installation d’une tâche planifiée reste une action distincte sur demande. Cette correction de procédure n’est pas une nouvelle recette Windows exécutée. Les mentions de branches dans le journal historique ci-dessus n’identifient pas le candidat courant.
