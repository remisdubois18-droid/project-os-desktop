# Vérification ciblée de levée : trousse de mesure Windows de la transcription locale (chantier M, demande M-8)
- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Vérification en lecture seule : aucun commit, aucun push, aucune écriture dans le dépôt principal. Tout s'est fait dans un worktree jetable (`$SP/lev5-kit`), retiré à la fin (`git worktree remove --force`, puis `git worktree prune`). Le dépôt principal est resté propre (`git status --porcelain` vide).

Environnement : VM Linux à 4 vCPU (AVX-512, 16 Go), partagée avec quatre autres relecteurs. Les durées ne sont donc pas représentatives. Python 3.12 dans un environnement virtuel du bloc-notes (numpy 2.2.6, soundfile 0.13.1, sherpa-onnx 1.13.8). Pas de Windows.

Étiquettes : [V] vérifié (exécuté ou lu), [H] hypothèse, [P] proposition.

**Têtes vérifiées**

Au début (22:19Z) :
- branche `origin/claude/chantier-m-fournisseurs` : `bc3f627` (2026-09-29T17:08:40Z) ;
- assemblage `origin/claude/cool-curie-c6snmd` : `03da945` (16:11:41Z) ;
- base commune : `09e08ea`.

Commits de M non intégrés :

| Commit | Heure | Contenu |
|---|---|---|
| `0df9335` | 16:19:35Z | produit |
| **`c4f13cd`** | **16:49:56Z** | **trousse** |
| **`7ccff1c`** | **16:55:30Z** | **trousse et compte rendu** |
| `47e56f0` | 17:02:42Z | produit |
| `bc3f627` | 17:08:40Z | fiche |

Seuls `c4f13cd` et `7ccff1c` touchent la trousse depuis `e2e16f3` : vérifié par `git log -- tests/fixtures/recordings/stt-eval`.

À la fin (23:26Z) :
- branche M inchangée (`bc3f627`) ;
- assemblage passé à `421b544` (22:20:47Z) : décisions R-35 à R-37, documentation seule. `git diff 03da945 421b544 -- tests/fixtures/recordings/stt-eval` est vide.

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `git worktree add --detach $SP/lev5-kit 03da945`, lien `node_modules`, `git merge --no-edit origin/claude/chantier-m-fournisseurs` | worktree | Fusion à blanc `d7f3702` sans conflit : 23 fichiers (+1 142, −291). |
| 2 | `git show --stat c4f13cd 7ccff1c` | worktree | 15 fichiers dans `c4f13cd` (dont la fiche). `7ccff1c` : fiche et `mesurer.py`, avec la sonde HTTPS précisée et l'empreinte du contenu des extraits. Inchangés : `sonde.py`, `sources.json`, `requirements-windows.txt` et les `.cmd`. |
| 3 | `python3.12 -m py_compile`, puis `python3.11 -m py_compile` sur les 13 fichiers `.py` de `stt-eval` et `trousse` | worktree | 13/13 compilés. |
| 4 | `git ls-files -s tests/fixtures/recordings/stt-eval` ; `git diff --numstat 03da945 origin/…m-fournisseurs` | dépôt | 26 fichiers suivis, tous textuels ; le plus grand est `mesurer.py` (33 975 octets). Aucun fichier binaire dans le diff. `.gitignore` exclut `travail/` et `enregistrements/*`. **Aucun binaire, modèle ni audio versionné.** |
| 5 | `git archive --format=zip … tests/fixtures/recordings/stt-eval`, puis lecture de l'archive | bloc-notes | Les 3 `.cmd` sont en CRLF dans l'archive (LF dans l'index, `.gitattributes` `eol=crlf`). 146 682 octets de fichiers. |
| 6 | `curl -sSL --fail` puis `sha256sum` sur : paquet NuGet Python 3.12.10, `silero_vad.onnx`, voix gilles, npm `sherpa-onnx-win-x64` 1.13.8, `whisper-bin-x64.zip`, `vosk-win64-0.3.45.zip` | bloc-notes | **6/6 conformes à `sources.json`.** Les 4 adresses `github.com` sont redirigées vers `release-assets.githubusercontent.com`. Cet hôte figure désormais dans le mode d'emploi et dans M-8. |
| 7 | `preparer.py --candidats canary-180m --sans-corpus`, réseau de la session | `TROUSSE_TRAVAIL` hors dépôt | 3 fichiers, chacun « SHA-256 relevé par M : conforme ». « Candidats prêts : canary-180m ». Code 0. |
| 8 | `mesurer.py --rapide --reseau-autorise --sans-questions --config tel-quel --candidats canary-180m`, avec un enregistrement simulé de 2,1 min (48 kHz stéréo, voix Piper) | idem | Code 0. Canary : facteur temps réel 0,318 (VM chargée), mémoire 771,3 Mo, TEM 7,2 % sur 319 mots (intervalle « non calculé », 7 unités). 0 mot inventé sur le silence, 2 sur le bruit, 0 socket ouvert. Tailles 207,2/139,2 Mo et 24,1/6,3 Mo, identiques à la revue précédente. Résultats (8 528 octets) : aucune suite de 4 mots d'une référence ni des 97 textes produits, aucun nom de fichier ni nom d'hôte. Console sans texte. |
| 9 | `t_reech.py`, `t_reech3.py` : rééchantillonnage | venv | Pour 8 fréquences d'entrée (8 000 à 96 000 Hz, dont 47 999) : le flux par blocs aléatoires donne exactement le calcul d'un seul bloc (écart 0,0), et la longueur est exacte. À 48 et 44,1 kHz : tons de 1 et 3 kHz à 0,5000 ; tons de 10, 12 et 20 kHz à 0,0000 ; 8,5 kHz à 0,0028 ; 7 kHz à 0,32 et 7,6 kHz à 0,12 (bande de transition au-dessus de 7,2 kHz). |
| 10 | `t_reech2.py` : calcul direct du même noyau | venv | Écart ≤ 1,5·10⁻⁷ (22 050, 44 100, 48 000 et 8 000 Hz) : la table polyphase est juste. |
| 11 | `t_memoire.py` (`preparer_extraits`) sous `prlimit --as=8589934592` : 1 h de WAV 48 kHz stéréo (691 Mo) et 2 h de MP3 44,1 kHz mono (71 Mo) | venv | **Pic de 115,9 Mo**, 324,6 s, 2 137 extraits. `segments.json` (qui contient les noms de fichiers) se trouve dans `travail/prive/segments`. |
| 12 | `t_reseau.py` : `etat_reseau()` dans la session | venv | `coupe = false` : connexions directes et mandataire joignables. |
| 13 | `t_reseau2.py` : connexions directes bloquées (simulé), mandataire local simulé | venv | Mandataire qui répond **407** à `CONNECT` → **« coupé »**. Mandataire qui répond **403** → **« coupé »**. Mandataire ordinaire → « présent ». Aucun mandataire visible (cas d'un fichier PAC) → **« coupé »**, avec `route par défaut: true` relevée mais non décisive. |
| 14 | `scenarios.py` : whisper-cli simulé (`WHISPER_CLI`, `TROUSSE_ESSAI`), réseau et veille simulés, sonde au repos ramenée à 3 s | venv | **16/18.** S0 à S9 et S11 réussis (voir « État des constats ») ; S10a et S10b échouent (TW2-3). |
| 15 | `t_sources.py` (S11) : `sources.json` modifié d'un octet | worktree, restauré | Exécutions refaites (4 appels, message « périmée »). |
| 16 | Référence à laquelle on ajoute « Nous rappelons la priorité donnée à l'application des règles de sécurité. » | copie de la trousse par `git archive` | « ERREUR : garde-fou : du texte (référence ou texte produit) apparaîtrait dans les résultats ; rien n'est écrit. » Code 1 ; **aucun fichier de résultats** (TW2-2). |
| 17 | `essai_manuel.py` avec `WHISPER_CLI=/bin/false` | idem | Code 0. Relevé écrit avec `minutes_reelles 0.0` et `audio_transcrit_min 0.0` ; les notes de gêne sont demandées ; aucune erreur affichée ni enregistrée (TW2-4). |
| 18 | `t_norm.py` : normalisation et alignement | venv | « 1 500 000 € » → « un million cinq cent mille euros ». « 3,5 % » → « trois virgule cinq pour cent ». « 14h30 » → « quatorze heures trente ». « le 1er » → « le premier ». « euh bon ben on commence hum » → « bon ben on commence ». « 2024 150 personnes » reste deux nombres. `aligner` et `edits` concordent sur 3 000 paires (0 écart). Référence tout en majuscules : 0 nom propre compté. |
| 19 | `preparer.extraire` puis `licences` sur les archives gilles et whisper-bin | venv | `MODEL_CARD` copié. L'archive whisper-bin ne contient toujours aucun fichier de licence. |
| 20 | `EmpecherVeille` avec `ctypes.windll` simulé et un `KeyboardInterrupt` | venv | Appels `0x80000001` puis `0x80000000` : la demande est libérée même en cas d'interruption. |
| 21 | `mutations.py` | worktree | **16/16 détectées** ; `git status --porcelain` vide après chacune. |
| 22 | `node scripts/controle/check-overlaps.mjs --chantier M` | worktree | 0 bloquant, 0 point à examiner. |
| 23 | Journal de la coordination `$SP/mc5-verify.log` | — | `exit=0` : frontières conformes, 0 chevauchement, 1 840 tests réussis et 7 ignorés, e2e 72 réussis et 1 ignoré. La trousse n'est pas exécutée par `verify`. |
| 24 | `git worktree remove --force`, `git worktree prune`, `git status --porcelain` | dépôt | Worktree retiré ; statut vide. |

Essais conservés (non versionnés) dans `$SP/essais-mc5-kit.test.ts.txt` (Python, 620 lignes). Journaux : `$SP/kitlev/mutations.log`, `$SP/kitlev/scenarios-final.log` et `$SP/kitlev/canary-run.log`.

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| TW-1 (bloquant) | **levé** (à confirmer sous Windows) | [V] `commun.EmpecherVeille` (`SetThreadExecutionState(ES_CONTINUOUS \| ES_SYSTEM_REQUIRED)`, libéré à la sortie, essai 20) entoure les exécutions de `mesurer.py` (l. 560) et d'`essai_manuel.py` (l. 57). La veille est détectée par l'écart entre `GetTickCount64` et `QueryUnbiasedInterruptTime` (sous Linux : `BOOTTIME` et `MONOTONIC`) ; au-delà de 5 s, l'exécution est invalide. S4 (30 s de veille simulée) : 4 exécutions invalides, `passages_valides 0`, qualité `null`, message « relancez ». S4b : tout est refait et valide au lancement suivant. Mutations MU3 et MU3b détectées. La ligne « veille » figure dans le mode d'emploi. Reste l'information TW2-7. |
| TW-2 (bloquant) | **levé** | [V] Lecture par blocs de 10 s et rééchantillonnage en flux (`reechantillonnage.py`) ; détection de parole en flux (`vad_segments_flux`, extraits de 20 s au plus). Essai n° 11 : 3 h d'enregistrements donnent un pic de **115,9 Mo** sous une limite de 8 Gio (contre 2 784 Mo pour 30 min avant correction). MU6 (lecture d'un seul bloc) : **4 582,6 Mo**, détectée. Le message « mémoire insuffisante » existe (l. 216-218 et 634-636) mais n'a pas été provoqué. |
| TW-3 (bloquant) | **levé** pour la reprise ; reste TW2-3 dans la synthèse | [V] Chaque exécution enregistre son contexte : empreinte du contenu des extraits, mode, fils, priorité, réseau coupé, empreinte de `sources.json`. Scénarios réussis : S0b (relance identique : rien n'est refait) ; S1 (essai rapide puis mesure complète : refait) ; S2 (enregistrement ajouté qui se classe en premier : refait, textes associés aux extraits actuels) ; S2b (même identifiant et même durée, contenu différent : refait) ; S3 (seule la référence change : extraits réutilisés, qualité recalculée) ; S6 (mesure réseau actif, puis réseau coupé : refait) ; S11 (`sources.json` modifié : refait). MU2, MU2b et MU2c détectées. Fichiers de résultats nommés à la seconde avec un suffixe aléatoire (l. 461). « Refaire un candidat » figure au mode d'emploi (étape 5). |
| TW-4 (réserve, R-31) | **levé** | [V] `PRIVE = TRAVAIL / "prive"` ; extraits, `segments.json`, textes produits et journaux y sont rangés. S0 : rien de sensible hors de `prive`, ni dans les résultats, ni dans la console ; mutation MU8 détectée. Le mode d'emploi dit « N'ouvrez que `travail\resultats` ». M-8, point (3), est mis à jour. |
| TW-5 (réserve) | **levé en partie** | [V] Le garde-fou utilise maintenant 3 connexions TCP, la route par défaut (relevée seulement) et une requête HTTPS par les mandataires du poste. Le contrôle est refait avant chaque exécution (S5b ; MU4 détectée) et au démarrage, avant les questions (S5a ; MU4c détectée). La requête par mandataire compte (MU4b détectée). Le champ est renommé `reseau_au_demarrage`, et `reseau_coupe_a_chaque_passage` est ajouté ; les adresses contactées sont dans le mode d'emploi. **Mais** un mandataire qui répond 407 ou 403, ou un mandataire configuré par fichier PAC, fait conclure « coupé » (essai n° 13) : voir TW2-1. |
| TW-6 (réserve) | **levé** (documentation et message) | [V] Section « Avant de commencer » : vérifier l'état du contrôle, ne pas le désactiver, utiliser un autre poste. `poste.py` lit la valeur de registre `VerifiedAndReputablePolicyState` (lecture seule). Une erreur d'import donne un message et le code 3 (`mesurer.py`, l. 63-78). Rien de cela n'a pu être essayé sous Windows. |
| TW-7 (réserve) | **levé** ; reste TW2-4 | [V] S9 : pour 0,1 min demandée, 0,11 min réelle ; moteur arrêté à l'échéance ; candidat et réglage demandés à l'écran ; aucun texte dans le relevé. |
| TW-8 (réserve) | **levé** | [V] `poste._recouper` compare avec numpy (`cpuid` et `xgetbv`) et produit `avx512f_retenu` et `desaccord_windows_numpy`. Sur la VM : numpy donne `avx512f` vrai, comme `/proc/cpuinfo`. |
| TW-9 (réserve) | **levé** | [V] Charge de tout le poste par exécution (`GetSystemTimes`, et `/proc/stat` sous Linux) et charge des autres processus déduite. L'ordre des candidats est inversé au second passage (l. 565). Voir l'information TW2-10. |
| TW-10 (réserve) | **levé** | [V] Filtre sinc à fenêtre de Kaiser, coupure à 7,2 kHz : essais n° 9 et 10 ; MU7 détectée. `run_model.load` et `build_corpus.resample` utilisent le même filtre. |
| TW-11 (mineur) | **levé** ; reste TW2-2 (faux positifs) | [V] Toutes les suites de 4 mots sont comparées, par intersection d'ensembles. S7 : suites aux positions 1, 2, 3, 5, 9 et 13, texte en majuscules et texte produit sont refusés ; le témoin sans texte est accepté. MU1 (texte injecté) est arrêtée par le garde-fou lui-même ; MU1c (ancien pas de 7) est détectée. Le contrôle s'applique aussi aux relevés manuels (`essai_manuel.py`, l. 76). |
| TW-12 (mineur) | **levé** | [V] Essai n° 18 ; les hésitations sont retirées des deux côtés ; les consignes sont corrigées. Le recalcul Linux publié dans la fiche (écarts de 0,4 point au plus) n'a **pas** été refait. |
| TW-13 (mineur) | **levé** | [V] Références tout en majuscules exclues du repérage des noms propres (essai n° 18). En dessous de 20 unités, l'intervalle vaut `null`, avec le nombre d'unités (essai n° 8 : 7). La docstring précise « intra-enregistrement ». |
| TW-14 (mineur) | **levé** ; restent TW2-5 et TW2-6 | [V] Réseau contrôlé avant les questions (l. 486-491). « Environ une journée par configuration » : cohérent avec la formule du code, qui donne environ 15 h avec 2 h d'enregistrements (calcul du relecteur : Σ RTF supposés 2,5 × (8 687 s + 3 × 828 s) × 2 passages ; durées d'audio reprises de la revue précédente, plus 300 s de réunion dans la passe B). Arrêt et reprise expliqués. Références en Windows-1252 acceptées et signalées. `release-assets.githubusercontent.com` ajouté. Commit et `git archive` décrits (CRLF vérifié, essai n° 5). La mention des « 2 premières minutes » reste inexacte : voir TW2-5. |
| TW-15 (mineur) | **levé** | [V] `is_relative_to` refuse `../vosk-evil/x` (S8). HTTPS exigé (MU5b détectée). `variable_essai` renvoie `None` sous Windows. `IncompleteRead`, `BadZipFile` et `TarError` sont interceptés (`preparer.py`, l. 158). Voir l'information TW2-9 (redirections). |
| TW-16 (information) | **levé** | [V] Le mode d'emploi décrit les 3 connexions, la requête HTTPS et le relevé de la route. |
| TW-17 (information) | sans objet (confirmé) | [V] 6 empreintes revérifiées (essai n° 6), plus Canary et le paquet npm par `preparer.py` (essai n° 7). |
| TW-18 (information) | **levé** | [V] Génération de Windows déduite du numéro de build (≥ 22000) ; `hyperviseur_present_indice` ; limites écrites dans `limites` des résultats. |
| TW-19 (information) | **levé** | [V] Motif `model_card*` ajouté ; `MODEL_CARD` copié (essai n° 19). L'archive whisper-bin n'a toujours pas de licence (fait établi). |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| TW2-1 | **réserve** | **Garde-fou réseau : il conclut « coupé » derrière un mandataire qui exige une authentification ou qui filtre, et derrière un fichier PAC.** [V] Un refus du mandataire au `CONNECT` (407, 403) lève dans `http.client` `OSError("Tunnel connection failed: 407 …")`, que urllib encapsule dans une `URLError` dont la cause n'est pas une `SSLError`. `mesurer.py` (l. 131-133) note alors « non joignable », contrairement à son propre commentaire (« une réponse HTTP, même d'erreur : le réseau passe », l. 130). Essai n° 13 : 407 donne « coupé », 403 donne « coupé ». [V, code de CPython 3.12] `getproxies_registry` ne lit que `ProxyEnable` et `ProxyServer` : un mandataire configuré par PAC ou WPAD n'est pas essayé, et la trousse conclut aussi « coupé ». La route par défaut est relevée (`true`) mais n'est pas décisive. [H] Les mandataires authentifiés sont courants en collectivité. Sur ces réseaux, la trousse mesurerait réseau branché et écrirait « coupé » dans les résultats. Le relevé des sockets des moteurs reste la preuve la plus forte (0 dans tous les essais). | Compter comme « réseau présent » toute réponse du mandataire, y compris `Tunnel connection failed`, et plus largement toute connexion TCP établie avec lui. Rendre la route par défaut décisive : Wi-Fi coupé et câble débranché, Windows n'en a plus [H]. Afficher alors l'interface concernée. Corriger la phrase du compte rendu. |
| TW2-2 | **réserve** | **Faux positif du garde-fou R-31 : les résultats contiennent des phrases fixes de la trousse, et une réunion qui emploie les mêmes mots bloque l'écriture de tout le fichier.** [V] 71 suites de 4 mots viennent de `LIMITES` (toujours présentes) et des messages de `CODES`. Exemples : « la priorité donnée à », « priorité donnée à l », « avant chaque exécution et ». Autre exemple : « non prise en charge », dans le message du code `0xC000001D` (instruction non prise en charge), c'est-à-dire l'échec attendu précisément dans la configuration « sans AVX-512 ». Il s'y ajoute les avertissements, les libellés des réglages (« 4 fils, priorité normale »), etc. Essai n° 16 : une référence contenant « la priorité donnée à l'application des règles » fait refuser l'écriture (code 1, aucun résultat). La relance reproduit l'échec, puisque les mesures sont réutilisées. Le mode d'emploi n'en dit rien. [H] Probabilité non négligeable sur 1 à 3 h de réunions d'une collectivité : le propriétaire peut perdre une journée de mesure sans résultat. Le défaut ne fait pas fuir de texte (la sécurité reste assurée). | Retirer de la comparaison les suites de 4 mots des textes fixes de la trousse, calculées depuis `LIMITES`, `CODES`, les notes, les avertissements et les libellés. Ou n'examiner que les champs libres. Ajouter ce message à « En cas d'échec » (ne pas transmettre, prévenir M). |
| TW2-3 | mineur | **La synthèse regroupe des exécutions faites dans un autre contexte.** [V] `chemins = sorted(dossier.glob(f"{cid}-A-*.json"))` (l. 602) et la boucle de la passe B (l. 607) ne filtrent pas sur le contexte courant. S10a : `--passages 3`, puis un enregistrement ajouté, puis 2 passages. `passages_valides 3` : l'exécution r3 périmée (161,1 s d'audio contre 225,7 s) entre dans les médianes. S10b : `--fils 2` après une mesure à 4 fils regroupe 5 exécutions, alors que `fils_passe_a = 2`. Accessible seulement par des options absentes du mode d'emploi (`--passages`, `--fils`). Autre cas, par lecture du code : si la passe A d'un candidat échoue après une passe B valide antérieure, le `continue` de la l. 577 laisse cette passe B périmée dans la synthèse. La qualité reste juste dans ces essais. | Ne résumer que les clés attendues du lancement courant dont le contexte est identique. Ou effacer, au démarrage, les fichiers dont le contexte diffère. |
| TW2-4 | mineur | **Relevé manuel : un échec du moteur passe inaperçu, et le réseau n'est pas contrôlé.** [V] Essai n° 17 : avec un moteur qui échoue immédiatement (cas du runtime Visual C++ absent pour whisper.cpp), le relevé est écrit avec 0 min d'audio et 0,0 min réelle ; les notes de gêne sont demandées ; ni `r["erreurs"]` ni `r["valide"]` ne sont affichés ou enregistrés. La veille n'apparaît que sous forme de nombre (`veille_s`). `essai_manuel.py` n'appelle pas `etat_reseau()`. | Afficher et enregistrer `erreurs` et `valide`. Ne pas demander de note si aucun audio n'a été transcrit. Relever l'état du réseau dans le relevé. |
| TW2-5 | mineur (mode d'emploi) | [V] La consigne « Ne touchez à rien pendant les 2 premières minutes » est inexacte : la sonde au repos démarre après les questions, la description du poste et la **préparation des extraits** (324,6 s ici pour 3 h d'enregistrements). Quelqu'un qui reprend son travail au bout de 2 min fausse la mesure au repos. La console affiche bien « ne touchez à rien » au bon moment. Pour « Refaire un candidat », le mode d'emploi ne donne ni la liste des identifiants (seulement un exemple), ni la façon d'ouvrir une invite de commandes dans le dossier. `--refaire` avec un identifiant inconnu annonce « effacées » sans rien signaler. | « Ne touchez à rien tant que la fenêtre affiche « ne touchez à rien » », ou lancer la sonde avant la préparation des extraits. Lister les 5 identifiants. Expliquer : taper `cmd` dans la barre d'adresse de l'Explorateur. Refuser un identifiant inconnu. |
| TW2-6 | mineur [H] | **Préparation derrière un mandataire.** [H, comportement documenté de curl] `curl.exe` (téléchargement de Python dans `1-preparer.cmd`) ne lit pas les réglages de mandataire de Windows, seulement les variables d'environnement. [V, code de CPython] urllib et pip lisent un `ProxyServer` fixe, mais ni un fichier PAC ni l'authentification (407). Sur un réseau qui n'offre qu'un mandataire, la préparation peut donc échouer dès le premier téléchargement. La section « En cas d'échec » ne parle que de sites bloqués. | Écrire dans le mode d'emploi que la préparation demande un accès direct à Internet (par exemple un autre réseau), puis que la mesure se fait réseau coupé. |
| TW2-7 | information [H] | **Veille moderne (Modern Standby) non couverte par les preuves.** Il n'est pas vérifié que `ES_SYSTEM_REQUIRED` maintienne les applications de bureau actives lorsque l'écran s'éteint sur un poste en veille moderne. Il n'est pas vérifié non plus que `QueryUnbiasedInterruptTime` s'arrête pendant une suspension des applications par le système (DAM). [V] `EmpecherVeille` ne couvre ni la préparation des extraits ni le calcul des tailles. Aucun effet sur les mesures : seulement un retard possible. | Détection complémentaire : un écart de plus de 5 s entre deux relevés de la boucle de 0,25 s signale une suspension, quelle qu'en soit la cause. En option, `ES_DISPLAY_REQUIRED` (sans droits) pendant la mesure. |
| TW2-8 | mineur (documentation) | [V] Fiche M : les sections « Protocole de l'évaluation Windows » (point 5 : « textes produits et journaux restent dans `travail/` ») et « Trousse de mesure Windows (point 3 c) » n'ont pas été mises à jour (`travail/prive`, veille, invalidation, contrôle à chaque exécution). Le contexte de M-8 renvoie à une section « Corrections de la trousse (TW-1 à TW-19) » qui n'existe pas : le texte est sous « Trousse de mesure Windows (TW-1 à TW-19) » du compte rendu de la relance. M-8 indique « commit indiqué au journal de ce jour », mais le journal ne désigne pas le commit de la trousse remise. `stt-eval/README.md` ne mentionne pas `reechantillonnage.py`. | Mettre à jour ces sections. Indiquer dans M-8 le commit de la trousse à remettre (`7ccff1c` ou suivant). |
| TW2-9 | information | [V] urllib suit les redirections, y compris vers `http://` : l'exigence HTTPS ne porte que sur l'adresse de départ. L'empreinte protège tout, sauf les 2 modèles Vosk, acceptés sans empreinte connue (comportement déclaré). La gêne « Project OS » « 4 = non ouvert » est enregistrée comme l'entier 4 sur une échelle de 0 à 3, avec un risque de mauvaise lecture. | Vérifier `r.geturl()`. Enregistrer `null` ou « non ouvert ». |
| TW2-10 | information | [V, lecture du code] Pendant la passe B, la sonde elle-même (environ 20 ms de calcul toutes les 100 ms) compte dans `cpu_autres_processus_moyen_pct`. Le biais est le même pour tous les candidats. | Le signaler dans `limites`. |

## Mutations

Détecteur : mes scénarios (`scenarios.py`), sauf mention contraire. Chaque mutation est restaurée par `git checkout --` ; `git status --porcelain` est vide après chacune.

| Mutation | Fichier | Résultat |
|---|---|---|
| MU1 : texte transcrit et références injectés dans les résultats, garde-fou actif | `mesurer.py` | **détectée par le garde-fou de la trousse** : code 1, aucun résultat |
| MU1b : même injection, garde-fou désactivé | `mesurer.py` | **détectée** (fuite de 99 textes dans les résultats) |
| MU1c : garde-fou limité aux positions multiples de 7 (ancien TW-11) | `mesurer.py` | **détectée** (S7) |
| MU2 : contexte ignoré à la reprise (résultat périmé réutilisé) | `mesurer.py` | **détectée** (S1, S2, S2b, S6) |
| MU2b : empreinte du contenu retirée de la signature des extraits | `mesurer.py` | **détectée** (S2b) |
| MU2c : mode rapide ou complet retiré du contexte | `mesurer.py` | **détectée** (S1) |
| MU3 : seuil de veille rendu inatteignable | `mesurer.py` | **détectée** (S4, S4b) |
| MU3b : écart des horloges ignoré | `surveillance.py` | **détectée** (S4, S4b) |
| MU4 : réseau non recontrôlé avant chaque exécution | `mesurer.py` | **détectée** (S5b : 4 exécutions enregistrées réseau revenu) |
| MU4b : requête HTTPS par mandataire ignorée | `mesurer.py` | **détectée** (`t_reseau2` : mandataire ordinaire vu comme « coupé ») |
| MU4c : contrôle du réseau au démarrage retiré | `mesurer.py` | **détectée** (S5a) |
| MU5 : SHA-256 non contrôlé | `preparer.py` | **détectée** (S8 : fichier à 1 bit inversé accepté) |
| MU5b : HTTPS non exigé | `preparer.py` | **détectée** (S8 : adresse `http://` tentée) |
| MU6 : lecture du fichier entier en un bloc | `reechantillonnage.py` | **détectée** (pic de 4 582,6 Mo contre 115,9 Mo) |
| MU7 : filtre anti-repliement retiré | `reechantillonnage.py` | **détectée** (`t_reech3`) |
| MU8 : fichiers sensibles hors de `travail/prive` | `commun.py` | **détectée** (S0 : `segments/segments.json` hors de `prive`) |

**Bilan : 16/16 mutations détectées.**

Note sur MU5 et MU5b : au premier passage, MU5b avait été comptée « détectée » à tort, à cause d'un fichier laissé par MU5, et mon test du HTTPS appelait ma propre fonction simulée. Le scénario a été corrigé (dossier remis à zéro, appel de la vraie fonction `telecharger`), puis MU5 et MU5b ont été rejouées : toutes deux détectées pour la bonne raison.

Non essayée : la suppression de `with EmpecherVeille()`, sans effet sous Linux (voir la section suivante).

## Ce qui n'a pas pu être essayé (Windows)

- **Veille** : effet réel de `SetThreadExecutionState` ; valeurs de `GetTickCount64` et de `QueryUnbiasedInterruptTime` après une vraie veille ou une hibernation ; poste en veille moderne (TW2-7) ; stratégie d'administration qui interdit aux applications d'empêcher la veille ; fermeture du capot.
- **Lanceurs `.cmd`** : `chcp 65001` avec des lanceurs UTF-8, `curl.exe`, refus par `Get-FileHash` d'une empreinte de Python fausse (lu seulement), `tar.exe` sur le paquet NuGet, `pip --require-hashes` dans ce Python, `errorlevel`, `pause`, arguments passés par `%*` (`--refaire`).
- **Relevés Windows** : `GetSystemTimes`, `GetProcessMemoryInfo`, `GetProcessTimes`, `WaitForSingleObject`, tables TCP et UDP, `IsProcessorFeaturePresent` 39 à 41, lecture de `VerifiedAndReputablePolicyState`, `GetPhysicallyInstalledSystemMemory`, commandes CIM, `Get-PhysicalDisk`, `SecurityCenter2`, `powercfg` en français, priorité `BELOW_NORMAL`, `TerminateProcess` à l'échéance.
- **Réseau réel** : Wi-Fi coupé ou câble débranché (absence de route par défaut), mandataire d'entreprise avec authentification NTLM ou Kerberos, fichier PAC ou WPAD, cartes virtuelles (Hyper-V, VPN). Les cas 407, 403 et PAC n'ont été que **simulés** (TW2-1).
- **Protections** : SmartScreen et marque « venant d'Internet » sur une archive extraite, Contrôle intelligent des applications actif (blocage de numpy, sherpa-onnx, whisper.cpp, Vosk), antivirus.
- **Moteurs** : `whisper-cli.exe` et ses DLL (runtime Visual C++, variante `ggml-cpu` choisie, format du journal, nommage `-otxt`) ; `libvosk.dll` par ctypes avec des chemins `mbcs` ; vrais modèles whisper.cpp et Vosk (hôtes fermés à la session). Ici, whisper.cpp n'a été représenté que par un moteur **simulé**.
- **Données** : décodage MP3 et OGG par le libsndfile de Windows (le MP3 a été lu sous Linux), références en Windows-1252 écrites par un vieux Bloc-notes, chemins longs ou accentués.
- **Matériel** : poste de 8 Go sans AVX-512, option « Mémoire maximale » de `msconfig`. La limite de 8 Gio posée ici porte sur l'espace d'adressage (`prlimit`), pas sur la mémoire physique.

## Vérité du compte rendu

**Conforme [V] :**
- TW-2 : « 1 h … pic de 68 Mo » (lecture et rééchantillonnage seuls) est cohérent avec mes 115,9 Mo pour 3 h, détection de parole comprise ;
- tons supprimés ou intacts, et flux identique au calcul d'un bloc ;
- TW-3 : ancienne mesure refaite, et passe A refaite après l'ajout d'un enregistrement ;
- TW-7 : « 0,21 min pour 0,2 » (je mesure 0,11 pour 0,1) ;
- TW-13, TW-15, TW-18, TW-19 ;
- hôtes complétés ;
- tailles de Canary identiques à la revue précédente ;
- aucun binaire, modèle ni audio versionné ;
- installateur non touché : ni `package.json`, ni `electron-builder.yml`, ni `DEPENDENCIES.md` ne figurent dans le diff.

**Plus large que le code [V] :**
- TW-5 : « une erreur de certificat ou une réponse HTTP compte comme « réseau présent » » est faux pour une réponse du mandataire à `CONNECT` (407, 403). « Mandataires compris » (M-8) ne vaut pas pour un fichier PAC (TW2-1).
- « Garde-fou contre toute suite de 4 mots » : exact, mais les faux positifs, qui bloquent l'écriture des résultats, ne sont pas dits (TW2-2).
- « Si vous en ajoutez ou en changez plus tard, les mesures déjà faites sont refaites automatiquement » : exact pour les exécutions. La synthèse peut regrouper des exécutions périmées avec des options non documentées (TW2-3).
- « Ne touchez à rien pendant les 2 premières minutes » (TW2-5).

**Références :**
- la section « Corrections de la trousse (TW-1 à TW-19) » citée dans M-8 n'existe pas sous ce titre ;
- M-8 ne désigne pas le commit de la trousse remise (TW2-8).

**Liste « non essayé sous Windows » de M :**
- honnête, et elle contient désormais la veille, le mandataire ou PAC, et le poste 8 Go sans AVX-512 ;
- il y manque la veille moderne et le téléchargement de Python par `curl.exe` derrière un mandataire.

**Non revérifié :** le recalcul des TEM Linux (TW-12) ; whisper.cpp construit sans AVX-512 ; l'échec consigné de Vosk.

**Produit :** le `npm run verify` annoncé par M sur `47e56f0` (code 0) concerne le produit, pas la trousse. Le journal de la coordination sur l'assemblage donne `exit=0`.

## Verdict : remettable sous réserves

Les trois défauts bloquants sont levés et vérifiés par exécution sous Linux :
- la veille est empêchée ; une veille simulée invalide l'exécution et la fait refaire ;
- 3 h d'enregistrements sont traitées avec un pic de 116 Mo ;
- les résultats périmés ne sont plus réutilisés dans les 7 scénarios de reprise.

Le garde-fou R-31, le rangement dans `travail\prive` et le contrôle SHA-256 sont effectifs ; les 16 mutations sont détectées. Les sources officielles et leurs empreintes sont conformes (6/6, plus Canary et le paquet npm). Toute la chaîne réelle de Canary fonctionne.

Deux réserves sont à corriger avant que le propriétaire lance `2-mesurer.cmd`. Ce sont de petites corrections, à vérifier ensuite de façon ciblée :
- **TW2-1** : garde-fou réseau trompé par un mandataire authentifié, filtrant ou configuré par PAC ;
- **TW2-2** : faux positif du garde-fou, qui peut faire perdre une journée de mesure sans aucun résultat.

Les questions de M-8 (poste, enregistrements, transcriptions de référence, hôtes) peuvent être présentées au propriétaire dès maintenant ; le choix lui revient. Le reste est mineur ou informatif. Rien n'a été vérifié sous Windows (voir la liste ci-dessus).

## Suites données par la coordination (2026-09-29)

- **Intégration** : les commits de la trousse (`c4f13cd`, `7ccff1c`) entrent sur `claude/cool-curie-c6snmd` avec la
  relance de M, comme prototype hors produit (`tests/fixtures/recordings/stt-eval/**`, attribué à `UC31.moteur-local`) ;
  la trousse n'est pas exécutée par `npm run verify` ; `npm run verify` sur l’assemblage final (cinq branches, libellés du journal, version 0.7.0) : vitest 1 840 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 72 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0. Aucun fichier de l'installateur n'est touché.
- **Remise au propriétaire** : **pas encore**. Les deux réserves **TW2-1** (garde-fou réseau derrière un mandataire
  authentifié, filtrant ou configuré par PAC) et **TW2-2** (faux positif du garde-fou R-31 sur les phrases fixes de la
  trousse, qui peut faire perdre une journée de mesure) sont corrigées par M, puis vérifiées de façon ciblée, avant
  que le propriétaire lance `2-mesurer.cmd`. Mineurs à corriger dans la même relance : TW2-3, TW2-4, TW2-5, TW2-6
  (mode d'emploi : accès direct à Internet pour la préparation), TW2-8 (fiche, commit de la trousse désigné dans M-8) ;
  informations TW2-7, TW2-9, TW2-10.
- **Questions de M-8** (poste, enregistrements avec l'accord des personnes, transcriptions de référence, hôtes
  `huggingface.co`, `alphacephei.com`, `release-assets.githubusercontent.com`) : présentées au propriétaire dès
  maintenant par la coordination, comme le relecteur l'estime possible ; le choix lui revient. Rien n'a été vérifié
  sous Windows.
