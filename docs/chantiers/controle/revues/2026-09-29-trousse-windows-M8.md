# Revue de la trousse de mesure Windows de la transcription locale (chantier M, demande M-8)
- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Revue en lecture seule. Le worktree a été retiré (`git worktree remove --force` puis `prune`) et le dépôt principal n'a pas été modifié (`git status --porcelain` vide). Tête revue : `363866c` sur `origin/claude/chantier-m-fournisseurs`. La trousse n'a pas changé depuis `235d8b5` (`git log` et `git diff 235d8b5..HEAD -- tests/fixtures/recordings/stt-eval` vides). Les essais ont tourné sur une VM Linux à 4 vCPU (AVX-512, 16 Go), partagée avec d'autres relecteurs (charge moyenne de 8 à 11). Les durées mesurées ici ne sont donc pas représentatives. Pas de Windows, et `npm run verify` n'a pas été lancé.

Étiquettes : [V] vérifié (exécuté ou lu), [H] hypothèse, [P] proposition.

## Commandes et résultats exacts

| # | Commande ou parcours (dans le bloc-notes, `TROUSSE_TRAVAIL` et `TROUSSE_ENREGISTREMENTS` pointant hors du dépôt) | Résultat |
|---|---|---|
| 1 | `git worktree add --detach $SP/rev-kit origin/claude/chantier-m-fournisseurs` ; `git log/diff 235d8b5..HEAD -- …/stt-eval` | Tête `363866c` ; trousse identique à `235d8b5`. |
| 2 | `curl -sSL --fail` puis `sha256sum` sur 8 sources de `sources.json` : paquet NuGet Python, silero_vad, 3 voix, npm `sherpa-onnx-win-x64`, `whisper-bin-x64.zip`, `vosk-win64-0.3.45.zip` | **8/8 conformes.** Les téléchargements GitHub sont redirigés vers `release-assets.githubusercontent.com`. |
| 3 | `pip download --require-hashes --no-deps --only-binary=:all: --platform win_amd64 --python-version 3.12 --abi cp312 -r requirements-windows.txt` | **6/6 roues conformes.** Les dépendances déclarées (`Requires-Dist`) sont toutes couvertes : sherpa-onnx → core ; soundfile → cffi, numpy ; cffi → pycparser. |
| 4 | Contenu des archives | Le paquet NuGet contient `tools/python.exe` et pip. whisper : `Release/whisper-cli.exe` et 9 `ggml-cpu-*.dll`, **sans fichier de licence**. Vosk : `vosk-win64-0.3.45/libvosk.dll` et 3 DLL MinGW. |
| 5 | Présence d'une signature Authenticode (répertoire de sécurité de l'en-tête PE) | **Signés** : `python.exe`, `python312.dll`, `vcruntime140.dll`. **Non signés** : `whisper-cli.exe`, `whisper.dll`, `ggml-cpu-x64.dll`, `libvosk.dll`, `libstdc++-6.dll`, `_sherpa_onnx.pyd`, `onnxruntime.dll`, `sherpa-onnx-c-api.dll`, tous les `.pyd` de numpy, `libsndfile_x64.dll`, `_cffi_backend.pyd`. |
| 6 | Lecture à la source sur `raw.githubusercontent.com` | whisper.cpp v1.9.4 `LICENSE` : MIT. vosk-api v0.3.45 `COPYING` : Apache-2.0. `models/README.md` v1.9.4 : SHA-1 de large-v3-turbo-q5_0 = `e050f797…`, identique à `sources.json`. `huggingface.co` et `alphacephei.com` : **403** pour moi aussi. |
| 7 | `t_qualite.py` : `qualite.aligner` comparé à `score.edits` | 3 000 paires aléatoires, **0 écart**. Cas de normalisation : voir TW-12. |
| 8 | `t_empreinte.py` : `preparer.preparer_fichier` contre un serveur HTTP local | 9 cas (voir « Mutations »). |
| 9 | `mesurer.py --sans-questions --config tel-quel --candidats canary-180m`, réseau actif | « Le réseau semble actif… », **code 2**, aucune mesure faite. |
| 10 | Réseau filtré simulé : 1.1.1.1, 8.8.8.8 et 9.9.9.9 injoignables, HTTPS par le mandataire joignable | `reseau_coupe()` renvoie **True**, alors qu'un téléchargement HTTPS réussit en parallèle (code 200). |
| 11 | `t_filtre.py` : `verifier_sans_texte` | 13 cas (voir « Mutations »). |
| 12 | `preparer.py --candidats canary-180m` | 7 fichiers, « SHA-256 relevé par M : conforme » pour chacun, corpus reconstruit, « Candidats prêts : canary-180m », code 0. Licences copiées : `package__README.md` seulement. |
| 13 | `mesurer.py --rapide --reseau-autorise …`, avec un enregistrement simulé en 48 kHz stéréo nommé `comite-Dupont-confidentiel.wav` (+ `.txt`) et un FLAC sans référence | Code 0 ; résultats de 9 014 octets. `grep` de « dupont », « confidentiel », du nom d'hôte et des chemins : **0**. Aucun texte dans la console. Canary : mémoire 797,7 Mo ; tailles 207,2/139,2 Mo (modèle) et 24,1/6,3 Mo (moteur) ; 0 socket ouvert ; TEM « long » 2,6 % [1,2 ; 4,1] ; `identique_linux` false, écart de 5,5 s. RTF 0,508 (machine chargée). |
| 14 | Inspection de `travail/` | `segments/segments.json` contient la **référence complète** (140 mots) et les **noms des fichiers d'origine**. Les journaux ne contiennent que des avertissements techniques de sherpa-onnx. |
| 15 | `run_model.load()` sur un WAV de 30 min en 48 kHz stéréo | **Pic de 2 784 Mo**, 15,5 s. |
| 16 | Tons purs à 10, 12 et 20 kHz échantillonnés à 48 kHz, passés par `load()` | Raies à 6 000, 4 000 et 4 000 Hz ; amplitudes 0,31, 0,26 et 0,27 (entrée 0,50). |
| 17 | `essai_manuel.py --candidat canary-180m --fils 2 --minutes 0.05` (3 s demandées) | **131 s réelles** ; le résultat indique `"minutes": 0.05`. |
| 18 | `mesurer.py` complet (sans `--rapide`), lancé après l'essai rapide | Code 0, résultats marqués `"mode": "complet"`. Le passage 1 rapide (375 s d'audio) est réutilisé. **TEM synthèse propre 95,7 %** (2 336 suppressions), bruitée **96,2 %** ; `sorties_identiques_entre_passages` false. Aucun avertissement. |
| 19 | Ajout de `a-ajout-tardif.flac` + `.txt`, puis relance | **enregistrement-1 : TEM 308,3 %** (les anciens textes sont comparés à la nouvelle référence). Le fichier de résultats de la même minute est **écrasé**. |
| 20 | Import de Python + numpy + soundfile + sherpa_onnx | Mémoire de base de l'hôte : 36 Mo. |
| 21 | `git diff --stat 8e32c3f~1 235d8b5 -- package.json electron-builder.yml DEPENDENCIES.md` ; ajouts non textuels | Vide ; aucun binaire, modèle ni audio ajouté. |

## Constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| TW-1 | **bloquant** | **Rien n'empêche la mise en veille pendant une mesure de plusieurs heures sans surveillance.** [V] Le code n'appelle pas `SetThreadExecutionState` et `LISEZMOI.md` ne parle ni de veille ni d'écran (aucune occurrence). La formule d'estimation de `mesurer.py` donne environ 14,3 h par configuration avec 2 h d'enregistrements (calcul ci-dessous en « Utilisabilité »). [H] Sous Windows, la veille sur inactivité ne tient pas compte de la charge processeur. Des postes administrés se mettent en veille au bout de 15 à 60 min. Si c'est le cas, les processus sont suspendus, les durées (`perf_counter`), le facteur temps réel et les retards de la sonde sont faussés, et rien ne le signale dans les résultats. | Appeler `SetThreadExecutionState(ES_CONTINUOUS \| ES_SYSTEM_REQUIRED)` dans `mesurer.py` et `essai_manuel.py` : sans droits, libéré à la sortie. Détecter les interruptions (écart entre horloge murale et `QueryUnbiasedInterruptTime`) et marquer le passage comme invalide. Ajouter une ligne « veille » dans le mode d'emploi. |
| TW-2 | **bloquant** | **Les enregistrements longs sont chargés entièrement en mémoire, rééchantillonnés avec des tableaux de 64 bits, dans le processus principal.** [V] 30 min en 48 kHz stéréo donnent un pic de 2 784 Mo (essai n° 15). Par extrapolation linéaire : environ 5,5 Go pour 1 h, environ 11 Go pour 2 h. La configuration « 8 Go » est exigée par R-34, et le mode d'emploi demande 1 à 3 h de réunions sans conseiller de découper les fichiers. [H] Sous Windows : pagination massive ou `MemoryError`, non interceptée, donc trace Python. La même charge pèse sur la « mémoire disponible minimale ». | Lire par blocs (`sf.blocks`), rééchantillonner par filtre (voir TW-10), détecter la parole et écrire les extraits au fil de la lecture, avec une mémoire bornée à quelques dizaines de Mo. Afficher un message clair en cas d'échec. |
| TW-3 | **bloquant** | **La reprise réutilise des résultats périmés et produit des taux d'erreur faux sans avertissement.** [V] La clé de cache (`candidat-passe-fils-priorité-passage`) ignore le mode, la signature des extraits et l'état du réseau. Après un essai rapide, la mesure complète donne 95,7 % et 96,2 % (essai n° 18). Après l'ajout d'un enregistrement, les identifiants des extraits se décalent : TEM de 308 % (essai n° 19). Scénario plausible pour le propriétaire : il mesure d'abord sans enregistrements (étape « facultative »), puis les ajoute ; les nouveaux fichiers ne sont alors jamais transcrits et comptent comme 100 % de suppressions. Le nom du fichier de résultats est à la minute : deux lancements dans la même minute s'écrasent. La seule procédure pour tout refaire (supprimer `travail/mesures/<configuration>`) figure dans le docstring, pas dans le mode d'emploi. | Enregistrer dans chaque résultat mis en cache la signature des extraits, le mode, `fils`, l'état du réseau et la version de `sources.json`, et invalider en cas d'écart. Nommer les résultats à la seconde avec un suffixe unique. Documenter « refaire un candidat ». |
| TW-4 | réserve (R-31) | [V] Pour l'option (b) (session Claude Code sur le poste), le mode d'emploi et M-8 ne demandent de protéger que `enregistrements`, `travail\textes` et `travail\journaux`. Or `travail\segments\segments.json` contient les **références complètes** et les **noms des fichiers**, et `travail\segments\*.wav` sont des morceaux audio des réunions (essai n° 14). | Regrouper tout ce qui est sensible dans `travail\prive\` et écrire : « n'ouvrir que `travail\resultats` ». Mettre M-8 à jour dans le même sens. |
| TW-5 | réserve | **Garde-fou « réseau coupé » incomplet.** [V] Il se limite à des connexions TCP vers 1.1.1.1:443, 8.8.8.8:53 et 9.9.9.9:443. Sur un réseau filtré qui passe par un mandataire (cas fréquent en collectivité [H]), il conclut « coupé » (essai n° 10). Le contrôle n'a lieu qu'au démarrage, alors que le champ s'appelle `reseau_coupe_pendant_la_mesure`. Par lecture du code : des mesures faites avec `--reseau-autorise` sont réutilisées puis étiquetées « coupé ». Le relevé des sockets par processus reste la preuve la plus solide : 0 socket ici. | Essayer aussi une requête HTTPS vers un hôte annoncé en passant par les mandataires du système (`urllib.request.getproxies`). Vérifier qu'aucune interface active n'a de route par défaut. Refaire le contrôle avant chaque exécution et l'enregistrer par passage. Renommer le champ. Mentionner les 3 adresses contactées. |
| TW-6 | réserve | [V] Hors Python, **aucun binaire natif n'est signé** : sherpa-onnx, ONNX Runtime, numpy, libsndfile, whisper.cpp, Vosk (essai n° 5). Le mode d'emploi laisse croire que le Contrôle intelligent des applications ne bloquerait que « le candidat concerné » (`whisper-cli.exe`, `libvosk.dll`). [H] S'il est actif, la construction du corpus et tous les candidats peuvent échouer, et l'import de numpy fait échouer `mesurer.py` dès le départ. | Faire vérifier l'état de ce contrôle **avant** de commencer (Sécurité Windows › Contrôle des applications et du navigateur), sans conseiller de le désactiver. Intercepter les erreurs d'import avec un message clair. |
| TW-7 | réserve | **Le relevé manuel ne dure pas « 5 min ».** [V] Chaque tour transcrit tout le lot : synthèse longue plus tous les enregistrements. 3 s demandées → 131 s réelles (essai n° 17). Avec 2 h d'enregistrements, un tour dure environ 24 min à un RTF de 0,2, et environ 2 h pour whisper.cpp à RTF 1. Le résultat enregistre la durée demandée, pas la durée réelle. Les arguments de `3-essai-manuel.cmd` exigent une invite de commande, ce que le mode d'emploi n'explique pas. | Limiter le lot à la durée demandée (extraits en boucle), arrêter le moteur à l'échéance, enregistrer la durée réelle. Fournir des lanceurs prêts à l'emploi pour chaque réglage. |
| TW-8 | réserve | **Relevé AVX-512 fragile.** [V] Il repose sur le seul `IsProcessorFeaturePresent(41)`, sans état « inconnu ». Le code reconnaît lui-même que la fonction renvoie « faux » quand Windows ne connaît pas la constante. [H] Sur certaines versions de Windows 10, « sans AVX-512 » peut donc être affirmé à tort, alors que c'est le critère de la configuration demandée. | Recouper avec `numpy._core._multiarray_umath.__cpu_features__` (cpuid et xgetbv, hors ligne, déjà dans la trousse ; donne `AVX512F: True` sur la VM de l'essai) et avec la ligne « CPU : » de whisper.cpp. Signaler tout désaccord. |
| TW-9 | réserve (méthode) | [V] **Les perturbations extérieures ne sont pas visibles** : seule la charge du processus du moteur est relevée. Sous charge concurrente, j'obtiens un RTF de 0,508 contre 0,102 chez M, et rien dans les résultats ne l'indique. De plus, les candidats sont mesurés l'un après l'autre (les deux passages d'un même candidat se suivent) : la maintenance automatique de Windows, l'antivirus ou l'échauffement du poste avantagent ou pénalisent un candidat selon l'heure [H]. | Relever la charge de tout le système (`GetSystemTimes`) par seconde et par passage. Alterner les candidats d'un passage à l'autre, dans l'ordre inverse au passage 2. |
| TW-10 | réserve (méthode) | [V] Le rééchantillonnage par interpolation linéaire, sans filtre anti-repliement (`run_model.load`, `build_corpus.resample`), replie les fréquences au-dessus de 8 kHz dans la bande de la parole (essai n° 16). Il touche tous les vrais enregistrements (44,1 ou 48 kHz). Tous les candidats reçoivent le même signal, mais le TEM absolu est pessimiste et le classement peut changer [H]. | Filtre passe-bas et rééchantillonnage polyphasé en numpy (ou soxr figé par empreinte). Même fonction pour la mesure Linux, en le signalant. |
| TW-11 | mineur | [V] Le filtre des textes ne teste que les 4-grammes qui commencent aux positions multiples de 7. **5 des 12 fuites essayées passent**, dont 4 mots consécutifs de la référence ; seules les fuites de 10 mots ou plus sont toujours détectées. Les descriptions (« un passage de 4 mots », « contrôle automatique ») sont donc trop larges. Aucun chemin du code ne place de texte dans les résultats (essai n° 13). | Tester tous les 4-grammes par intersection d'ensembles, y compris les textes de la passe B. Appliquer le même contrôle aux fichiers `manuel-*.json`. |
| TW-12 | mineur (méthode, commun avec `score.py`) | [V] « 1 500 000 » est normalisé en « mille cinq cents zéro » ; les nombres d'un million ou plus restent en chiffres ; « 3,5 » devient « trois cinq » ; « 14h30 » devient « quatorze h trente ». Un « euh » produit par le moteur compte comme insertion, alors que `CONSIGNES-TRANSCRIPTION.md` affirme que ne pas écrire les hésitations pénalise tout le monde de la même façon : c'est inexact. Pertinent pour des réunions budgétaires. | Corriger `score.py` et la trousse ensemble (la normalisation doit rester identique), retirer les hésitations des deux côtés, puis recalculer la mesure Linux. À défaut, dire dans les consignes d'écrire les grands nombres en lettres. |
| TW-13 | mineur (méthode) | [V] Les références Common Voice sont en majuscules : 31 mots sur 36 sont comptés comme « noms propres », la mesure est donc sans objet pour cette condition. L'intervalle d'une référence de 144 mots (3 blocs) vaut [20,6 ; 20,9] : bien trop étroit. | Exclure les références tout en majuscules. Exiger au moins 20 unités pour un intervalle (sinon « non calculé »). Dire qu'il s'agit d'une incertitude intra-enregistrement. |
| TW-14 | mineur (utilisabilité) | [V] Le mode d'emploi dit « première minute » : c'est 2 min (2 × 60 s au repos). Les 4 questions sont posées avant le refus « réseau actif ». « Plusieurs heures » sous-estime la durée : la formule du code donne environ 14,3 h par configuration avec 2 h d'enregistrements (Σ RTF supposés 2,5 × (8 687 s + 3 × 528 s) × 2), soit environ 29 h pour deux configurations. Le mode d'emploi n'explique pas comment arrêter une mesure. Un fichier de référence non UTF-8 (ancien Bloc-notes) ou un `MemoryError` produit une trace Python. La liste des hôtes à autoriser omet `release-assets.githubusercontent.com` (et [H] les CDN de huggingface). La branche ou le commit à récupérer n'est pas indiqué. Les `.cmd` sont en LF dans l'index (CRLF seulement à l'extraction git ou à l'archive ZIP). | Annoncer « environ une journée par configuration ». Expliquer l'arrêt (fermer la fenêtre) et la reprise. Messages d'erreur en français. Compléter la liste des hôtes. Remettre une archive ZIP datée avec son empreinte SHA-256. |
| TW-15 | mineur (sécurité) | [V] Les modèles Vosk sont acceptés sans empreinte (confiance au premier usage) : ce sont des données, pas du code, et l'empreinte relevée figure dans les résultats. Le contrôle des chemins de zip compare des préfixes : `../vosk-evil/` passe, tout en restant dans `travail`. Le schéma `https` n'est pas vérifié par le code. Les variables `WHISPER_CLI`, `WHISPER_MODELE`, `VOSK_LIB`, `TROUSSE_ESSAI` et `TROUSSE_TRAVAIL` peuvent désigner des binaires non vérifiés ou contourner le contrôle de préparation. `IncompleteRead` et `BadZipFile` ne sont pas interceptés. | Utiliser `Path.is_relative_to`, refuser tout ce qui n'est pas `https`, réserver les variables d'essai à Linux, intercepter ces deux exceptions. |
| TW-16 | information (R-31) | [V] Console, résultats et journaux sans texte, sans nom de fichier ni nom d'hôte. Aucun envoi : seulement des téléchargements `GET`, plus les 3 sondes TCP du garde-fou, qui établissent une connexion sans envoyer de données. | Mentionner les sondes dans le mode d'emploi. |
| TW-17 | information (empreintes) | [V] Toutes les entrées ont une empreinte, sauf les 2 modèles Vosk (déclaré). Le modèle whisper est contrôlé par le SHA-1 publié, conforme à la source. 5 SHA-256 concordent avec la fiche de M (l. 463 : Parakeet, Canary, zipformer, silero, npm). Les 4 autres (Python, 3 voix, whisper-bin, vosk-bin) ne figurent pas dans la fiche, mais je les ai revérifiés moi-même. L'empreinte de Python est contrôlée par `Get-FileHash` et le refus est sûr en cas d'échec (lecture du code). | — |
| TW-18 | information | [H] `HypervisorPresent` vaut vrai sur les postes physiques où la VBS est active : mauvais indicateur de machine virtuelle. `ProductName` affiche « Windows 10 » sous Windows 11 : utiliser le numéro de build. [V] La mémoire de sherpa-onnx et de Vosk inclut l'hôte Python (environ 36 Mo), whisper.cpp est natif ; écart faible, à signaler comme limite. La sonde n'imite ni le fil d'interface ni la priorité donnée à l'application au premier plan. | Mentionner ces limites dans les résultats. |
| TW-19 | information (licences) | [V] Lu à la source : whisper.cpp MIT, vosk-api Apache-2.0, sherpa-onnx Apache-2.0 (roue), Python PSF (`tools/LICENSE.txt`), `MODEL_CARD` des voix (CC0 / CC-BY 4.0 / CC-BY-SA 4.0), tous conformes aux déclarations. **Non lu** (403) : modèles NVIDIA, conditions GGML sur huggingface, modèles Vosk, SUMM-RE. Aucun texte juridique définitif ; les 7 points à faire valider sont listés dans la fiche. Les `MODEL_CARD` ne sont pas copiés dans `travail\licences`, et l'archive whisper ne contient pas de licence. | Ajouter `model_card*` aux motifs de copie. |

## Mutations des garde-fous

| Garde-fou | Mutation | Résultat |
|---|---|---|
| Empreinte | fichier conforme | accepté [V] |
| Empreinte | 1 bit du fichier inversé | **refusé**, fichier supprimé, rien d'extrait [V] |
| Empreinte | empreinte attendue modifiée d'un caractère | **refusé** [V] |
| Empreinte | même empreinte écrite en majuscules | refusé (faux refus, sans danger) [V] |
| Empreinte | `sha1_publie` faux | **refusé** [V] |
| Empreinte | aucune empreinte (cas Vosk) | accepté, empreinte relevée (prévu par conception) [V] |
| Téléchargement | URL en `http://` | accepté : le schéma n'est pas vérifié, seule l'empreinte protège [V] |
| Extraction | zip contenant `../../../x` | **refusé**, rien d'écrit hors de `travail` [V] |
| Extraction | zip contenant `../vosk-evil/x` | accepté, écrit dans `travail\moteurs\vosk-evil` [V] |
| Réseau | réseau actif, sans option | **code 2**, aucune mesure [V] |
| Réseau | 3 adresses filtrées, mandataire HTTPS joignable | conclut « coupé » : faux négatif [V, simulé] |
| Réseau | mesures faites avec `--reseau-autorise`, puis relance réseau coupé | réutilisées et étiquetées « coupé » [V, lecture du code] |
| Filtre des textes | référence complète ; 4 premiers mots ; référence en majuscules ; retour à la ligne ; texte produit court complet ; texte avec guillemets ; fuite dans une clé | **refusés** [V] |
| Filtre des textes | mots 2 à 5 de la référence ; 6 mots hors pas de 7 ; mots 2 à 5 d'un texte produit ; passage entre guillemets seul ; 3 mots | **non détectés** [V] |
| Témoin | aucun texte | écrit normalement [V] |
| Reprise | essai rapide puis mesure complète ; ajout d'un enregistrement | TEM faux (95,7 % ; 308 %), sans avertissement [V] |

## Ce qui n'a pas pu être essayé (Windows)

- **Lanceurs `.cmd`** : `curl.exe`, `Get-FileHash` et refus d'une empreinte de Python fausse (lu seulement), `tar.exe` sur le paquet NuGet, installation pip dans ce Python, `chcp 65001` avec des lanceurs UTF-8, chemins avec espaces ou accents, `errorlevel`, `pause`.
- **Relevés Windows** : `GetProcessMemoryInfo` après la fin du processus, `GetProcessTimes`, `WaitForSingleObject`, tables TCP/UDP (structures relues contre la documentation, non exécutées), `IsProcessorFeaturePresent` 39 à 41 selon les versions de Windows, CIM, `Get-PhysicalDisk` sans droits, `SecurityCenter2`, `powercfg` en français, encodage de sortie de PowerShell.
- **Ordonnancement** : priorité `BELOW_NORMAL`, résolution du minuteur de la sonde, priorité donnée à l'application au premier plan.
- **Moteurs Windows** : `whisper-cli.exe` (runtime Visual C++, choix de la variante ggml-cpu, format du journal, nommage `-otxt`) ; `libvosk.dll` par ctypes avec chemins `mbcs`. Je n'ai reconstruit ni whisper.cpp sans AVX-512 ni le parcours d'échec de Vosk sous Linux. Les vrais modèles sont hébergés sur des hôtes fermés pour moi aussi.
- **Environnement du poste** : SmartScreen et marque « venant d'Internet », Contrôle intelligent des applications, antivirus, **veille**, `msconfig` à 8 Go, vraie coupure Wi-Fi ou Ethernet, mandataire ou fichier PAC d'entreprise, chemins longs, décodage MP3 par libsndfile Windows, références en ANSI, matériel 8 Go sans AVX-512.

## Vérité du compte rendu de M

- **Conforme [V]** :
  - préparation (10 fichiers attendus : 13 entrées moins 3 sur des hôtes fermés ; 403 constatés) ;
  - contrôle d'empreinte effectif ;
  - chaîne complète de Canary : sonde au repos, passe A, 3 réglages de passe B, tailles, qualité, garde-fou, console sans texte ;
  - chiffres : mémoire 797,7 Mo contre 785 Mo chez M ; TEM long 2,6 % [1,2 ; 4,1] contre 2,7 % [1,2 ; 4,1] ; tailles identiques (207/139 et 24,1/6,3 Mo) ;
  - synthèse Piper non déterministe (écart de 5,5 s ici, 2,9 s chez M) ;
  - `run_model.py` : simple extraction de la détection de parole en générateur, sans changement de logique ;
  - installateur inchangé et aucun binaire dans le dépôt.
- **Non revérifié** : whisper.cpp construit sans AVX-512 avec le modèle d'essai ; échec consigné de Vosk. Le code est cohérent avec ces descriptions.
- **Plus large que le code [V]** :
  - « 5 min » pour le relevé manuel (TW-7) ;
  - « première minute » (en réalité 2 min) ;
  - « plusieurs heures » (en réalité environ 14 h) ;
  - « contrôle automatique » contre toute fuite de texte (TW-11) ;
  - « le candidat concerné » noté non mesuré en cas de blocage (TW-6) ;
  - « reprise automatique » (sans invalidation, TW-3) ;
  - liste des dossiers à ne pas ouvrir (TW-4) ;
  - « la variante chargée est relevée » : seulement dans le journal local, les résultats ne portent que le jeu d'instructions ;
  - garde-fou « réseau coupé » (TW-5).
- **Liste « non essayé sous Windows »** : honnête, mais incomplète. Il manque la veille, le blocage possible de sherpa-onnx et numpy, les réseaux avec mandataire, et la mémoire des longs enregistrements.

## Verdict : à corriger avant remise

Trois défauts bloquants faussent ou empêchent les mesures demandées par R-34 sur le parcours normal :
- la veille n'est pas empêchée pendant des heures de mesure sans surveillance (TW-1) ;
- les enregistrements longs sont chargés entièrement en mémoire, ce qui est incompatible avec la configuration 8 Go (TW-2) ;
- la reprise réutilise des résultats périmés et produit des taux d'erreur faux sans avertissement (TW-3).

À corriger en même temps : TW-4 (R-31) et TW-5. La sécurité des téléchargements (empreintes toutes vérifiées) et l'absence de texte dans les résultats et la console sont établies.

## Suites données par la coordination (2026-09-29)

- **Non remise au propriétaire** : la trousse n'est pas présentée tant que TW-1 à TW-3 ne sont pas corrigés et
  vérifiés (vérification ciblée). Elle entre dans le dépôt avec la relance de M comme prototype hors produit (aucun
  binaire, modèle ni audio ; jamais exécutée par `verify`).
- **Relance de M (trousse)** : TW-1 (veille empêchée sans droits, interruptions détectées et passage invalidé), TW-2
  (lecture par blocs, mémoire bornée, message clair), TW-3 (invalidation des résultats réutilisés, noms uniques,
  « refaire un candidat » documenté), TW-4 (R-31 : tout le sensible dans `travail\prive\`, M-8 mis à jour), TW-5
  (garde-fou réseau avec mandataires, contrôle par passage), TW-6 à TW-10 (réserves), TW-11 à TW-15 (mineurs), TW-16 à
  TW-19 (informations). Hôtes : `release-assets.githubusercontent.com` à ajouter à la liste ; ouverture des hôtes de
  la session de M toujours à la main du propriétaire.
- Après correction : vérification ciblée, puis présentation au propriétaire (M-8), avec le mode d'emploi et la liste de
  ce qui lui est demandé.
