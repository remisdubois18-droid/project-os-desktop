# Trousse de mesure de la transcription locale sous Windows — mode d'emploi

Préparée par le chantier M (mission 3, décision R-34 du 2026-09-29, précisée vers 12:00Z ; corrigée après la revue
« trousse Windows » du 2026-09-29) pour comparer, **sur votre poste Windows**, les moteurs de transcription qui
pourraient être livrés dans l'installateur de Project OS : **Parakeet** et **Canary** (avec sherpa-onnx),
**whisper.cpp** (modèle Whisper large-v3-turbo) et **Vosk** (grand et petit modèle français). Tous les candidats sont
mesurés de la même façon, sur le même corpus.

Rien n'est choisi par la trousse : elle produit des chiffres, que vous relisez puis transmettez si vous le souhaitez.

## Ce que fait la trousse, et ce qu'elle ne fait pas

- **Rien n'est installé dans Windows** : tout se trouve dans ce dossier (sous-dossier `travail`). Aucun droit
  d'administrateur n'est demandé. **Pour tout supprimer, effacez ce dossier.**
- **Rien n'est envoyé par la trousse** : vos enregistrements et les textes produits restent sur le poste (si une
  session Claude Code lance la mesure, ce qu'elle lit part vers le service Claude, voir plus bas). Tout ce qui est sensible
  (morceaux audio de vos réunions, références, textes produits, journaux des moteurs) est rangé dans
  **`travail\prive`**. Le fichier de résultats (`travail\resultats`) ne contient **que des chiffres et la description
  du poste** (processeur, mémoire, version de Windows…), jamais d'audio ni de texte transcrit, ni le nom du poste, de
  l'utilisateur ou de vos fichiers. Un contrôle refuse d'écrire les résultats si une suite de 4 mots d'une référence ou
  d'un texte produit s'y trouvait (partout, sauf la description du poste). **Relisez-le avant de le transmettre.**
- **N'ouvrez que `travail\resultats`** (et ne faites ouvrir que lui à une session Claude Code qui tournerait sur ce
  poste, voir « Mesure lancée par une session Claude Code ») : jamais `enregistrements`, `corpus-public` ni
  `travail\prive`. Aucun texte transcrit n'est affiché dans la fenêtre.
- **Aucune protection de Windows n'est désactivée ni contournée** (voir « Avant de commencer »).
- La préparation se fait **en ligne, une seule fois** ; la mesure se fait **réseau coupé**. Pour le vérifier, la trousse
  regarde, avant la mesure et avant chaque exécution : s'il existe une **route par défaut** (décisif : Wi-Fi coupé et
  câble débranché, Windows n'en a plus) ; si une connexion vers `1.1.1.1:443`, `8.8.8.8:53` ou `9.9.9.9:443` aboutit
  (sans envoyer de données) ; si le mandataire réglé sur le poste répond (même par un refus, par exemple une demande
  d'identification) ; si une requête HTTPS vers `github.com` obtient une réponse. Si l'un de ces essais réussit, la mesure
  ne démarre pas (ou s'interrompt), et la fenêtre dit quels essais ont réussi ; au démarrage, sous Windows, elle nomme
  aussi la carte réseau qui porte la route par défaut. Un mandataire décrit par un fichier de
  configuration automatique (PAC) n'est pas lu : la route par défaut le couvre. Une carte réseau virtuelle (VPN,
  machine virtuelle) peut garder une route : déconnectez le VPN ou désactivez cette carte le temps de la mesure. Pendant la
  mesure, la trousse relève en plus toute connexion ouverte par les moteurs.
- **La mise en veille est empêchée** pendant la mesure, sans droits (l'écran peut s'éteindre, le poste reste actif). Si
  le poste se met quand même en veille (fermeture du capot, règle imposée par l'administrateur), l'exécution en cours
  est **invalidée** et refaite au lancement suivant.

## Ce qu'il vous faut

- Un poste Windows 10 (version 1803 ou plus récente) ou Windows 11, 64 bits, **sans GPU dédié utilisé** (s'il y en a
  un, il est seulement noté), **branché sur secteur**, capot ouvert.
- **Environ 8 Go d'espace disque libre** ; préparation : 3,5 Go à télécharger (15 à 45 min selon la connexion), puis
  5 à 10 min de préparation du corpus.
- Idéalement **de vrais enregistrements de réunions en français** (voir plus bas) : 1 à 3 heures au total, avec
  l'accord des personnes enregistrées (qui relève de vous) ; **un seul enregistrement d'environ 30 min** avec sa
  référence est accepté (choix du 2026-09-30), complété par un corpus public et les voix de synthèse. Les fichiers longs sont lus en flux : leur durée ne pèse pas
  sur la mémoire.
- Du temps : **environ une journée par configuration** avec 2 heures d'enregistrements (la durée estimée s'affiche au
  début). Deux configurations sont demandées (voir plus bas).
- **Placez le dossier de la trousse dans un chemin court sans accents ni espaces**, par exemple
  `C:\mesure-transcription` (certains moteurs lisent mal les chemins accentués).

## Avant de commencer

- **Contrôle intelligent des applications** (Windows 11) : ouvrez *Sécurité Windows › Contrôle des applications et du
  navigateur › Contrôle intelligent des applications* et notez son état. S'il est **activé**, il bloque les programmes
  et bibliothèques non signés : or, hors Python lui-même, **aucun** des moteurs ni des bibliothèques de mesure n'est
  signé (sherpa-onnx, ONNX Runtime, numpy, libsndfile, whisper.cpp, Vosk). La mesure échouera alors dès le départ, avec
  un message. **Ne le désactivez pas pour cette mesure** (sa désactivation peut ne pas être réversible) : utilisez un
  autre poste, et dites-le au chantier M. L'état relevé figure dans les résultats.
- **Fichiers `.cmd` venant d'Internet** : si la trousse a été téléchargée sous forme d'archive, Windows peut afficher
  « Windows a protégé votre ordinateur » (SmartScreen) ou un avertissement de sécurité à l'ouverture. La trousse
  n'est pas signée (aucun certificat n'est acheté). C'est à vous de décider de l'exécuter après avoir vérifié son
  origine (votre dépôt) ; une copie obtenue par `git clone` ne porte pas cette marque.
- **Antivirus** : il peut analyser les gros fichiers de modèle et ralentir la préparation ; il est relevé dans les
  résultats, jamais désactivé par la trousse.
- **whisper.cpp** a besoin du runtime Visual C++ 2015-2022 de Microsoft (`MSVCP140.dll`, `VCOMP140.dll`), présent sur la
  plupart des postes. S'il manque, le candidat est noté « non mesuré » (code `0xC0000135`) ; l'installer (droits
  d'administrateur) relève de votre décision.

## Étapes

1. **Obtenir la trousse** : le dossier `tests\fixtures\recordings\stt-eval` du dépôt Project OS, à la version que la
   coordination vous indique (branche et commit) : `git clone` du dépôt puis `git checkout <commit>`, ou (recommandé
   si une session Claude Code lance la mesure) l'archive ZIP ci-dessous.
   Pour une archive ZIP reproductible, la coordination peut la produire par
   `git archive --format=zip -o trousse.zip <commit> tests/fixtures/recordings/stt-eval` et vous en donner l'empreinte
   SHA-256 (les lanceurs `.cmd` y sont en fins de ligne Windows).
2. **Enregistrements (facultatif mais recommandé)** : déposez-les dans `windows\enregistrements` **avant la première
   mesure** avec, pour chacun, sa transcription de référence (même nom, extension `.txt`, texte UTF-8 de préférence ; un
   ancien texte en « ANSI » est accepté et signalé), en suivant `CONSIGNES-TRANSCRIPTION.md`. Formats lus : WAV, FLAC,
   OGG, MP3. Un enregistrement WebM de Project OS doit d'abord être converti (par exemple exporté en WAV depuis un
   logiciel audio que vous avez déjà) ; sans référence, un enregistrement sert seulement à la vitesse et à la mémoire.
   Si vous en ajoutez ou en changez plus tard, les mesures déjà faites sont **refaites automatiquement**.
   **Corpus public (facultatif)** : dans cette version, **aucun corpus public n'est prêt** : la licence de SUMM-RE est
   compatible avec la mesure (CC BY-SA 4.0, lue à la source), mais ses fichiers (format Parquet) demandent une
   conversion qui n'existe pas encore. Deux possibilités, à votre choix : attendre la conversion (revue) **avant la
   première mesure** ; ou mesurer sans corpus public, avec la limite écrite dans le rapport. Un corpus ajouté **après**
   la première mesure fait refaire toutes les mesures (environ une journée par configuration). Quand un corpus est
   prêt : ses fichiers audio et leurs références (`.txt`, même nom) vont dans `windows\corpus-public` ; un fichier
   sans référence y est ignoré ; tous les candidats sont mesurés sur le même corpus.
3. **Préparer (accès direct à Internet)** : la préparation a besoin d'un accès **direct** à Internet, **sans mandataire**
   (par exemple le réseau domestique ou un partage de connexion) ; le téléchargement de
   Python (`curl.exe`) ne lit pas les réglages de mandataire de Windows. Double-cliquez sur `windows\1-preparer.cmd`. Il télécharge Python (paquet officiel
   sans installation), les paquets de mesure, les moteurs, les modèles, les voix de synthèse, en **contrôlant
   l'empreinte** de chaque fichier ; puis il reconstruit le corpus de synthèse de la mesure Linux. Un fichier qui
   échoue n'empêche pas les autres ; relancer reprend là où il s'était arrêté.
4. **Couper le réseau** (Wi-Fi désactivé, câble débranché), fermer ce qui n'est pas ordinaire, **ouvrir vos
   applications bureautiques habituelles** (traitement de texte, messagerie, navigateur) et Project OS si possible,
   brancher le poste sur secteur.
5. **Mesurer** : double-cliquez sur `windows\2-mesurer.cmd`. Il vérifie d'abord que le réseau est coupé, puis pose
   quatre questions (configuration, applications ouvertes, Project OS ouvert, mode d'alimentation), puis prépare les
   extraits (quelques minutes avec des enregistrements longs). **Ne touchez à rien entre le message « ne touchez à rien »
   et le message « vous pouvez reprendre le poste »** (réactivité au repos, deux fois 60 s). Ensuite, le poste peut rester sans surveillance.
   - **Arrêter** : fermez la fenêtre (ou Ctrl+C). **Reprendre** : relancez `2-mesurer.cmd` ; ce qui est déjà mesuré dans
     les mêmes conditions est gardé, le reste est fait.
   - **Refaire un candidat** (par exemple après l'installation du runtime Visual C++) : ouvrez le dossier `windows` dans
     l'Explorateur, tapez `cmd` dans la barre d'adresse puis Entrée (une invite de commandes s'ouvre dans ce dossier),
     puis tapez par exemple `2-mesurer.cmd --refaire whispercpp-turbo`. Identifiants : `parakeet-v3`, `canary-180m`,
     `whispercpp-turbo`, `vosk-fr`, `vosk-small-fr` (plusieurs : séparés par des virgules ; un identifiant inconnu est
     refusé).
6. **Relevé manuel (5 min, facultatif mais demandé)** : double-cliquez sur `windows\3-essai-manuel.cmd`, choisissez le
   candidat et le réglage proposés ; une transcription tourne 5 minutes pendant que vous travaillez normalement ; notez
   ensuite la gêne ressentie (0 à 3). Recommencez pour un autre candidat ou réglage si vous le souhaitez.
7. **Relire et transmettre** : les résultats sont dans `windows\travail\resultats\` (`resultats-….json`,
   `manuel-….json`). Relisez-les ; transmettez-les si vous le souhaitez.
8. **Effacer** : supprimez le dossier (ou au moins `windows\travail` et `windows\enregistrements`) quand vous n'en avez
   plus besoin.

## Mesure lancée par une session Claude Code

Choix du 2026-09-30 : une session Claude Code **sur ce poste** peut lancer la préparation et la mesure, puis résumer
les résultats. Elle ne doit jamais ouvrir `enregistrements`, `corpus-public` ni `travail\prive`. Les réglages
ci-dessous le rendent **plus difficile**, pas impossible : lisez « Ce que les réglages ne garantissent pas ».

- **Installation** : à votre main (Claude Code et Git pour Windows, dont son outil de commandes a besoin), selon la
  documentation officielle ; la trousse n'installe rien.
- **Obtenir la trousse pour la session** : de préférence **l'archive ZIP** de l'étape 1 (seulement le dossier
  `stt-eval`). Avec un `git clone` du dépôt entier, la session trouverait au-dessus d'elle les consignes de développement
  du dépôt ; les réglages les écartent (`claudeMdExcludes`, essayé sous Linux), mais l'archive évite la question.
- **Démarrer** : double-cliquez sur **`windows\session\demarrer-session.cmd`**. Il lance
  `claude --permission-mode default --add-dir ..\travail\resultats` dans le dossier `session`, qui ne contient que
  ses consignes (`.claude\rules\consignes-session.md`), ses réglages (`.claude\settings.json`) et trois lanceurs ; le
  seul autre dossier ouvert est `travail\resultats`. Au premier lancement, Claude Code demande si vous faites confiance
  à ce dossier : **acceptez une fois** (sinon ses autorisations ne s'appliquent pas).
- **Mode à garder** : le mode **Manuel** (chaque action hors des deux lanceurs vous est demandée). **Jamais** le mode
  automatique, jamais `--dangerously-skip-permissions`, et ne répondez **jamais** « Oui, ne plus demander » : chaque
  demande se refuse ou s'accepte une seule fois. Les réglages désactivent les modes « contourner » et automatique.
- **Réglages** (`.claude\settings.json`), essayés sous Linux :
  - lecture refusée dans `enregistrements`, `corpus-public`, `travail\prive` ; écriture refusée dans ces dossiers,
    dans `travail\resultats` et dans `session` (règles `//**/windows/…`) ;
  - lectures refusées **hors des dossiers de travail** (`session` et `travail\resultats`) par les outils de fichiers
    et par les commandes de lecture reconnues (`cat`, `head`, `tail`, `grep`, `awk`, `base64`…) ;
  - commandes `python`, `sh`, `bash`, `node`, `cmd`, `powershell`, `cp`, `mv`, `curl` refusées ; outils de recherche
    et d'accès au Web refusés ;
  - seules commandes permises sans vous demander : `./session-preparer.cmd` et `./session-mesurer.cmd`, **sans
    argument** (un argument vous est demandé : refusez) ;
  - outil PowerShell coupé (`CLAUDE_CODE_USE_POWERSHELL_TOOL=0`) : les commandes passent par Git Bash.
- **Déroulement** : la session lance `session-preparer.cmd` (réseau actif) ; la préparation s'ouvre dans **une fenêtre à
  part** ; attendez-en la fin, **ne la faites jamais relancer tant qu'elle tourne** (une seconde est refusée ; le
  verrou ne couvre pas l'amorçage de `1-preparer.cmd` — téléchargement de Python et des paquets —, d'où cette consigne,
  TW6-2). Puis la
  session lance `session-mesurer.cmd` : la mesure s'ouvre dans **une fenêtre à part**, **attend que vous coupiez le
  réseau** (au plus 2 h), puis vous **pose elle-même ses questions** ; ne touchez à rien jusqu'au message « vous pouvez
  reprendre le poste ». **Quittez alors la session** (`/exit`) : elle n'a plus rien à faire pendant la mesure (environ
  une journée) et occuperait de la mémoire (gênant pour la configuration 8 Go). Quand la fenêtre de mesure affiche
  « Terminé », rebranchez le réseau, relancez `demarrer-session.cmd` et demandez le résumé : la session lit
  `travail\resultats`. Le relevé manuel (`3-essai-manuel.cmd`) se lance **vous-même**.
- **Ne renommez pas** les dossiers `enregistrements`, `corpus-public`, `travail\prive` et `travail\resultats` : les
  protections de la session en dépendent (TW6-1).
- **Refusez toute autre demande** de la session (lecture ailleurs, autre commande, argument, envoi) : elles ne font pas
  partie de ce mode d'emploi. Relire et transmettre les résultats reste à vous.

### Ce que les réglages ne garantissent pas

(a) Une règle de lecture ne vise que les fichiers **nommés** par une commande ; un programme qui lit des fichiers par
    lui-même (script Python, Node…) n'est arrêté que par le refus de ces commandes (liste ci-dessus, qui ne peut pas
    être complète) et **par votre refus** de toute commande non prévue.
(b) Sous Windows, Claude Code n'a **pas de bac à sable** du système (disponible seulement sous macOS, Linux et WSL2) :
    aucune barrière du système ne s'ajoute aux règles.
(c) Les consignes de la session (`consignes-session.md`) ne sont qu'**une consigne au modèle** : elles ne changent pas ce
    que Claude Code autorise ; seuls les réglages et vos refus comptent.
(d) Le **mode** compte : en mode automatique, un classificateur accepterait à votre place ; avec
    `--dangerously-skip-permissions`, plus rien ne vous est demandé ; « Oui, ne plus demander » enregistre une
    autorisation durable. Restez en mode Manuel (`demarrer-session.cmd`).
(e) **PowerShell** : l'outil est coupé par les réglages ; s'il était réactivé, les autorisations et refus écrits pour
    Git Bash ne le viseraient pas, et l'effet des règles de lecture sur `Get-Content`, `type`, `copy` n'est **pas
    vérifié**.
(f) Tout ce que la session lit (résultats, messages des lanceurs) **part vers le service Claude** (Anthropic) pour être
    traité : c'est la limite du choix « session Claude Code » ; les enregistrements, eux, ne sont lus que par les
    scripts de mesure, sur le poste.

**Essais** : sous Linux seulement (fiche du chantier M, compte rendu TW5) ; **rien n'a été essayé sous Windows**
(passage par `start` et `cmd /c`, Git Bash, boîte de confiance, chemins des règles sous Windows, mise en arrière-plan
des commandes longues, session laissée ouverte pendant la mesure).

## Configurations demandées

- **Le poste tel quel** : répondre « 1 » à la première question.
- **8 Go de mémoire, processeur sans AVX-512** :
  - *AVX-512* : la trousse relève si le processeur l'a (champ `avx512f_retenu` des résultats, lu par l'instruction
    `cpuid` et recoupé avec Windows ; un désaccord est signalé). Beaucoup de processeurs de bureau et portables courants
    en sont dépourvus. **Si le vôtre l'a, ne faites pas cette configuration** : la limite sera écrite dans le rapport
    (choix du 2026-09-30 : mesure sur votre PC personnel seulement). Désactiver AVX-512 sur un processeur qui l'a n'est
    pas fiable pour ces moteurs.
  - *8 Go* : un poste de 8 Go, ou un poste plus grand limité à 8 Go par l'option de démarrage de Windows (droits
    d'administrateur, réversible, à votre main) : touche Windows + R, `msconfig`, onglet **Démarrage**, **Options
    avancées…**, cocher **Mémoire maximale** et saisir `8192`, valider, redémarrer. **Pour annuler** : même chemin,
    décocher **Mémoire maximale**, valider, redémarrer. Répondre « 2 » à la première question ; la trousse relève la
    mémoire visible et la mémoire installée (l'écart prouve la limite).
- Les réglages de la passe « usage simultané » (nombre de fils, priorité basse) sont appliqués automatiquement ; l'ordre
  des candidats est inversé au second passage, et la charge de tout le poste est relevée pendant chaque exécution.

## En cas d'échec

- Un téléchargement échoue : relancez `1-preparer.cmd`. Si un site est bloqué par votre réseau (`github.com` et
  `release-assets.githubusercontent.com`, `api.nuget.org`, `pypi.org`, `files.pythonhosted.org`, `registry.npmjs.org`,
  `huggingface.co` et ses serveurs de fichiers, `alphacephei.com`), le candidat correspondant reste non préparé et les
  autres sont mesurés.
- Une empreinte ne correspond pas : le fichier est supprimé et jamais utilisé ; signalez-le au chantier M.
- « Le réseau semble actif » : la mesure refuse de démarrer (ou s'interrompt) tant que le réseau n'est pas coupé.
- « Mémoire insuffisante » : fermez d'autres applications ou découpez l'enregistrement concerné, puis relancez.
- « Une bibliothèque de mesure ne se charge pas » : voir « Avant de commencer » (Contrôle intelligent des applications).
- « garde-fou : du texte … apparaîtrait dans les résultats ; rien n'est écrit » : **ne transmettez rien** et prévenez
  le chantier M (par la coordination), sans lui envoyer vos fichiers ; les mesures restent sur le poste et seront
  reprises après correction.
- La préparation échoue dès le premier téléchargement derrière un mandataire d'entreprise : utilisez un autre accès à
  Internet pour la préparation (voir l'étape 3), puis coupez le réseau pour la mesure.

## Ce que contient la trousse

| Fichier | Rôle |
|---|---|
| `1-preparer.cmd`, `2-mesurer.cmd`, `3-essai-manuel.cmd` | lanceurs (double-clic) |
| `sources.json` | adresses officielles, empreintes, licences déclarées de chaque fichier téléchargé |
| `requirements-windows.txt` | paquets Python de mesure, versions et empreintes figées |
| `trousse\preparer.py` | téléchargement contrôlé, extraction, relevé des licences, corpus |
| `trousse\mesurer.py` | extraits, exécutions, surveillance, tailles, qualité, résultats |
| `trousse\moteur.py` | processus d'un moteur sherpa-onnx ou Vosk |
| `trousse\surveillance.py` | mémoire, processeur (du moteur et du poste), veille, connexions réseau du processus mesuré |
| `trousse\sonde.py` | réactivité ressentie par une application pendant la transcription |
| `trousse\qualite.py` | taux d'erreur sur les mots, incertitude, remarques |
| `trousse\poste.py` | description du poste |
| `trousse\essai_manuel.py` | relevé manuel de 5 minutes |
| `..\reechantillonnage.py` | lecture en flux et rééchantillonnage filtré vers 16 kHz |
| `CONSIGNES-TRANSCRIPTION.md` | comment écrire les transcriptions de référence |
| `session\` | réglages, consignes et lanceurs (`demarrer-session.cmd`, `session-preparer.cmd`, `session-mesurer.cmd`) d'une session Claude Code sur le poste |
| `enregistrements\`, `corpus-public\` | vos enregistrements et un corpus public (jamais versionnés ni envoyés) |

Protocole complet : fiche du chantier M (`docs/chantiers/M-fournisseurs.md`, section « Protocole de l'évaluation
Windows »).
