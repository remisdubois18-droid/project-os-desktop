# Trousse de mesure de la transcription locale sous Windows — mode d'emploi

Préparée par le chantier M (mission 3, décision R-34 du 2026-09-29, précisée vers 12:00Z) pour comparer, **sur votre
poste Windows**, les moteurs de transcription qui pourraient être livrés dans l'installateur de Project OS :
**Parakeet** et **Canary** (avec sherpa-onnx), **whisper.cpp** (modèle Whisper large-v3-turbo) et **Vosk** (grand et
petit modèle français). Tous les candidats sont mesurés de la même façon, sur le même corpus.

Rien n'est choisi par la trousse : elle produit des chiffres, que vous relisez puis transmettez si vous le souhaitez.

## Ce que fait la trousse, et ce qu'elle ne fait pas

- **Rien n'est installé dans Windows** : tout se trouve dans ce dossier (sous-dossier `travail`). Aucun droit
  d'administrateur n'est demandé. **Pour tout supprimer, effacez ce dossier.**
- **Rien n'est envoyé** : vos enregistrements et les textes produits restent sur le poste. Le fichier de résultats ne
  contient **que des chiffres et la description du poste** (processeur, mémoire, version de Windows…), jamais d'audio
  ni de texte transcrit, ni le nom du poste ou de l'utilisateur. Un contrôle automatique refuse d'écrire les résultats
  s'il y trouvait du texte transcrit. **Relisez-le avant de le transmettre.**
- **Aucun texte transcrit n'est affiché** dans la fenêtre (utile si une session Claude Code tourne sur ce poste : ne lui
  faites pas ouvrir `enregistrements`, `travail\textes` ni `travail\journaux`).
- **Aucune protection de Windows n'est désactivée ni contournée** (voir « Avertissements de Windows »).
- La préparation se fait **en ligne, une seule fois** ; la mesure se fait **réseau coupé**, pour prouver que tout
  fonctionne sans téléchargement.

## Ce qu'il vous faut

- Un poste Windows 10 (version 1803 ou plus récente) ou Windows 11, 64 bits, **sans GPU dédié utilisé** (s'il y en a
  un, il est seulement noté).
- **Environ 8 Go d'espace disque libre** ; préparation : 3,5 Go à télécharger (15 à 45 min selon la connexion), puis
  5 à 10 min de préparation du corpus.
- Idéalement **de vrais enregistrements de réunions en français** (voir plus bas) : 1 à 3 heures au total, avec
  l'accord des personnes enregistrées (qui relève de vous).
- Du temps : la mesure complète d'une configuration dure **plusieurs heures** (la durée estimée s'affiche au début ;
  si elle est interrompue, la relancer reprend là où elle s'était arrêtée).
- **Placez le dossier de la trousse dans un chemin court sans accents ni espaces**, par exemple
  `C:\mesure-transcription` (certains moteurs lisent mal les chemins accentués).

## Étapes

1. **Obtenir la trousse** : copiez le dossier `tests\fixtures\recordings\stt-eval` du dépôt Project OS (il contient
   `windows`, et les scripts communs avec la mesure Linux). Le plus simple : `git clone` du dépôt, ou téléchargement
   de l'archive du dépôt depuis GitHub puis extraction.
2. **Enregistrements (facultatif mais recommandé)** : déposez-les dans `windows\enregistrements` avec, pour chacun, sa
   transcription de référence (même nom, extension `.txt`, texte UTF-8), en suivant `CONSIGNES-TRANSCRIPTION.md`.
   Formats lus : WAV, FLAC, OGG, MP3. Un enregistrement WebM de Project OS doit d'abord être converti (par exemple
   exporté en WAV depuis un logiciel audio que vous avez déjà) ; sans référence, un enregistrement sert seulement à la
   vitesse et à la mémoire.
3. **Préparer (réseau actif)** : double-cliquez sur `windows\1-preparer.cmd`. Il télécharge Python (paquet officiel
   sans installation), les paquets de mesure, les moteurs, les modèles, les voix de synthèse, en **contrôlant
   l'empreinte** de chaque fichier ; puis il reconstruit le corpus de synthèse de la mesure Linux. Un fichier qui
   échoue n'empêche pas les autres ; relancer reprend là où il s'était arrêté.
4. **Couper le réseau** (Wi-Fi désactivé, câble débranché), fermer ce qui n'est pas ordinaire, **ouvrir vos
   applications bureautiques habituelles** (traitement de texte, messagerie, navigateur) et Project OS si possible,
   brancher le poste sur secteur.
5. **Mesurer** : double-cliquez sur `windows\2-mesurer.cmd` et répondez aux quatre questions (configuration, applications
   ouvertes, Project OS ouvert, mode d'alimentation). **Ne touchez à rien pendant la première minute** (mesure de la
   réactivité au repos). Ensuite, le poste peut rester sans surveillance.
6. **Relevé manuel (5 min, facultatif mais demandé)** : double-cliquez sur `windows\3-essai-manuel.cmd` ; une
   transcription tourne pendant que vous travaillez normalement ; notez ensuite la gêne ressentie (0 à 3). Pour un autre
   candidat ou réglage : `3-essai-manuel.cmd --candidat canary-180m --fils 2 --basse`.
7. **Relire et transmettre** : les résultats sont dans `windows\travail\resultats\` (`resultats-….json`,
   `manuel-….json`). Relisez-les ; transmettez-les si vous le souhaitez.
8. **Effacer** : supprimez le dossier (ou au moins `windows\travail` et `windows\enregistrements`) quand vous n'en avez
   plus besoin.

## Configurations demandées

- **Le poste tel quel** : répondre « 1 » à la première question.
- **8 Go de mémoire, processeur sans AVX-512** :
  - *AVX-512* : la trousse relève si le processeur l'a (champ `avx512f` des résultats). Beaucoup de processeurs de bureau
    et portables courants en sont dépourvus. Si le vôtre l'a, cette configuration demande **un autre poste** (préférable)
    ou une machine virtuelle au processeur masqué (vitesse moins représentative, à signaler en répondant « 3 »).
    Désactiver AVX-512 sur un processeur qui l'a n'est pas fiable pour ces moteurs.
  - *8 Go* : un poste de 8 Go, ou un poste plus grand limité à 8 Go par l'option de démarrage de Windows (droits
    d'administrateur, réversible, à votre main) : touche Windows + R, `msconfig`, onglet **Démarrage**, **Options
    avancées…**, cocher **Mémoire maximale** et saisir `8192`, valider, redémarrer. **Pour annuler** : même chemin,
    décocher **Mémoire maximale**, valider, redémarrer. Répondre « 2 » à la première question ; la trousse relève la
    mémoire visible et la mémoire installée (l'écart prouve la limite).
- Les réglages de la passe « usage simultané » (nombre de fils, priorité basse) sont appliqués automatiquement.

## Avertissements de Windows

- **Fichiers `.cmd` venant d'Internet** : si la trousse a été téléchargée sous forme d'archive, Windows peut afficher
  « Windows a protégé votre ordinateur » (SmartScreen) ou un avertissement de sécurité à l'ouverture. La trousse
  n'est pas signée (aucun certificat n'est acheté). C'est à vous de décider de l'exécuter après avoir vérifié son
  origine (votre dépôt) ; une copie obtenue par `git clone` ne porte pas cette marque.
- **Contrôle intelligent des applications** (Windows 11) : il peut bloquer un programme non signé (par exemple
  `whisper-cli.exe` ou `libvosk.dll`). Le candidat concerné est alors noté « non mesuré » avec le code d'erreur.
  **Ne le désactivez pas pour cette mesure** (sa désactivation peut ne pas être réversible).
- **Antivirus** : il peut analyser les gros fichiers de modèle et ralentir la préparation ; il est relevé dans les
  résultats, jamais désactivé par la trousse.
- **whisper.cpp** a besoin du runtime Visual C++ 2015-2022 de Microsoft (`MSVCP140.dll`, `VCOMP140.dll`), présent sur la
  plupart des postes. S'il manque, le candidat est noté « non mesuré » (code `0xC0000135`) ; l'installer (droits
  d'administrateur) relève de votre décision.

## En cas d'échec

- Un téléchargement échoue : relancez `1-preparer.cmd`. Si un site est bloqué par votre réseau (`huggingface.co`,
  `alphacephei.com`, `github.com`, `api.nuget.org`, `pypi.org`, `files.pythonhosted.org`, `registry.npmjs.org`), le
  candidat correspondant reste non préparé et les autres sont mesurés.
- Une empreinte ne correspond pas : le fichier est supprimé et jamais utilisé ; signalez-le au chantier M.
- « Le réseau semble actif » : la mesure refuse de démarrer tant que le réseau n'est pas coupé.

## Ce que contient la trousse

| Fichier | Rôle |
|---|---|
| `1-preparer.cmd`, `2-mesurer.cmd`, `3-essai-manuel.cmd` | lanceurs (double-clic) |
| `sources.json` | adresses officielles, empreintes, licences déclarées de chaque fichier téléchargé |
| `requirements-windows.txt` | paquets Python de mesure, versions et empreintes figées |
| `trousse\preparer.py` | téléchargement contrôlé, extraction, relevé des licences, corpus |
| `trousse\mesurer.py` | extraits, exécutions, surveillance, tailles, qualité, résultats |
| `trousse\moteur.py` | processus d'un moteur sherpa-onnx ou Vosk |
| `trousse\surveillance.py` | mémoire, processeur, connexions réseau du processus mesuré |
| `trousse\sonde.py` | réactivité ressentie par une application pendant la transcription |
| `trousse\qualite.py` | taux d'erreur sur les mots, incertitude, remarques |
| `trousse\poste.py` | description du poste |
| `trousse\essai_manuel.py` | relevé manuel de 5 minutes |
| `CONSIGNES-TRANSCRIPTION.md` | comment écrire les transcriptions de référence |

Protocole complet : fiche du chantier M (`docs/chantiers/M-fournisseurs.md`, section « Protocole de l'évaluation
Windows »).
