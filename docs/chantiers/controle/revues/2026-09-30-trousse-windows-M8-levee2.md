# Vérification ciblée de levée : trousse de mesure Windows (TW2, chantier M, demande M-8)
- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30** (09:41Z à 10:25Z). Vérification en lecture seule : aucun commit, aucun push, aucune écriture dans le dépôt principal. Tout s'est fait dans un worktree jetable (`$SP/lev6-kit`), retiré à la fin (`git worktree remove --force`, puis `git worktree prune`). Le dépôt principal est resté propre (`git status --porcelain` vide).

Environnement : VM Linux à 4 vCPU (16 Go), partagée avec les autres relecteurs ; les durées ne sont pas représentatives. Python 3.12 dans un environnement virtuel du bloc-notes (numpy 2.2.6, soundfile 0.13.1, sherpa-onnx 1.13.8). **Pas de Windows.** Le produit de M est revu par un autre relecteur : seuls la trousse (`tests/fixtures/recordings/stt-eval/**`) et les passages de la fiche qui la concernent sont examinés ici.

Étiquettes : [V] vérifié (exécuté ou lu), [H] hypothèse, [P] proposition.

**Têtes vérifiées**

Au début (09:41Z) :
- branche `origin/claude/chantier-m-fournisseurs` : `e458761` (2026-09-29T23:58:26Z) ;
- assemblage `origin/claude/cool-curie-c6snmd` : `9124e7f` (2026-09-30T08:02:14Z) ;
- base commune : `95d065a`.

Commits de M non intégrés :

| Commit | Heure | Contenu |
|---|---|---|
| **`f9faa76`** | **23:52:01Z** | **trousse** (6 fichiers de `stt-eval`, +187 −78) ; produit ; fiche |
| `474e4d8` | 23:52:17Z | fiche : M-8 désigne `f9faa76` comme trousse à remettre |
| `e458761` | 23:58:26Z | fiche : vérification consignée |

Seul `f9faa76` touche la trousse : vérifié par `git log 9124e7f..origin/claude/chantier-m-fournisseurs -- tests/fixtures/recordings/stt-eval`. `git diff f9faa76 e458761 -- tests/fixtures/recordings/stt-eval` est vide : la trousse désignée dans M-8 est bien celle de la tête de branche. `git diff 95d065a 9124e7f -- tests/fixtures/recordings/stt-eval` est vide : l'assemblage n'a pas touché la trousse depuis la base.

À la fin (10:25Z) : branche M inchangée (`e458761`) ; assemblage inchangé (`9124e7f`).

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `git worktree add --detach $SP/lev6-kit 9124e7f`, lien `node_modules`, `git merge --no-edit origin/claude/chantier-m-fournisseurs` | worktree | Fusion à blanc sans conflit : 12 fichiers (+426 −113). Trousse : `README.md`, `LISEZMOI.md`, `essai_manuel.py`, `mesurer.py`, `preparer.py`, `surveillance.py`. Ni `package.json`, ni `electron-builder.yml`, ni `DEPENDENCIES.md`. |
| 2 | `python3.12 -m py_compile`, puis `python3.11 -m py_compile` sur les 13 fichiers `.py` de `stt-eval` et `trousse` | worktree | 13/13 compilés avec les deux versions. |
| 3 | Environnement d'essai reconstruit : venv ; voix gilles (`sources.json`) téléchargée ; `gen_court.py` de la revue précédente | bloc-notes | SHA-256 de la voix `9f4fdd26…c521`, conforme à `sources.json`. Enregistrement simulé `b-reunion.wav` (48 kHz stéréo) régénéré, avec une référence identique octet pour octet (`cmp`) ; `a-ajout-tardif.flac` de 81,4 s. |
| 4 | `scenarios6.py` (reprend S0 à S11 et ajoute S7b-d, S10c, S12, S14, S15, S16) : whisper-cli **simulé**, réseau, veille et arrêt de la surveillance simulés | venv | Premier passage : 27/28. S10b a échoué **par une erreur de mon attente** : le réglage « tous les cœurs » (4 fils, priorité normale) est un réglage légitime du lancement courant. Attente corrigée, puis `cumul,base` relancés : 12/12. **Bilan : 28/28.** |
| 5 | `t_reseau3.py` : connexions directes bloquées (seule la boucle locale répond), route par défaut simulée, 14 cas de mandataire | venv | **13/14.** R1 à R12 conformes (voir TW2-1). R13 échoue : port invalide → `ValueError` (TW3-2). R10b confirme une limite (TW3-2). |
| 6 | `t_reseau.py` : `etat_reseau()` réel dans la session | venv | « présent » en 4,0 s : route par défaut, TCP 1.1.1.1 et 9.9.9.9, mandataire joignable, HTTPS. `interface: null` (hors Windows). |
| 7 | `preparer.py --candidats canary-180m --sans-corpus`, sur une copie `git archive` de l'arbre fusionné (identique à `f9faa76` pour la trousse) | `TROUSSE_TRAVAIL` hors dépôt | 3 fichiers, chacun « SHA-256 relevé par M : conforme ». Les redirections réelles de `github.com` vers `release-assets.githubusercontent.com` (HTTPS) passent le nouveau contrôle TW2-9. Code 0. |
| 8 | `mesurer.py --rapide --reseau-autorise --sans-questions --config tel-quel --candidats canary-180m` (Canary **réel**, enregistrement simulé de 2,1 min) | idem | Code 0. Facteur temps réel 0,387 (VM chargée), mémoire 771,7 Mo, TEM 8,8 % sur 319 mots (intervalle `null`, 7 unités), 0 mot inventé sur le silence, 2 sur le bruit, 0 socket. Tailles 207,2/139,2 Mo et 24,1/6,3 Mo (identiques à la revue précédente). Résultats de 8 748 octets : aucune suite de 4 mots de la référence ni des 98 textes produits ; aucun nom de fichier ni nom d'hôte ; console sans texte. **Chaînes examinées par le garde-fou : aucune** (`_textes_libres(res) == []`). |
| 9 | Suites de 4 mots de la trousse (`trousse/*.py` et `sources.json`) comparées à trois textes de réunion simulés | venv | 11 735 suites dans la trousse ; `corpus-reunion.txt` (608 suites), `b-reunion.txt` (316) et une référence d'1 h (264) : **0 en commun**. La soustraction ne masque rien sur ces textes. |
| 10 | `t_memoire.py` sous `prlimit --as=8589934592` : 1 h de WAV 48 kHz stéréo (691 Mo) | venv | Pic de 115,8 Mo, 89,7 s, 710 extraits (inchangé : `reechantillonnage.py` n'est pas modifié). |
| 11 | `t_reech3.py` | venv | `RESULTAT OK`. |
| 12 | Essai de la proposition P1 (copie modifiée : exclusion réduite à `poste`, clés comparées) : groupes `s0,garde,garde2,faux,manuel` | copie hors worktree | 10/10 ; 12/13 injections dans des champs de la trousse refusées (seule `poste` acceptée) ; aucun faux positif (S7c, S12). Voir TW3-1. |
| 13 | `mutations6.py` : 16 mutations de la revue précédente (motifs adaptés) et 16 nouvelles | worktree | **32/32 détectées** ; `git status --porcelain` vide après chacune. |
| 14 | `node scripts/controle/check-overlaps.mjs --chantier M` | worktree | 0 bloquant, 0 point à examiner ; « aucun chevauchement trouvé ». |
| 15 | Journal de la coordination `$SP/mc6-verify.log` (terminé à 09:42) | — | `exit=1` : frontières conformes ; aucun chevauchement ; vitest : 1 864 réussis, **4 échoués**, 7 ignorés. Les 4 échecs sont des dépassements du délai de 10 s d'un `beforeEach` (`formats-classeurs`, `proposals-kinds`, `documents-export-vues`, `risks`), sur une machine chargée par cinq relecteurs. Aucun ne touche M ni la trousse, que `verify` n'exécute pas. Le journal s'arrête après vitest. |
| 16 | `git worktree remove --force`, `git worktree prune`, `git status --porcelain` | dépôt | Worktree retiré ; statut vide. |

Essais conservés (non versionnés) dans `$SP/essais-mc6-kit.test.ts.txt` (Python, 654 lignes : `scenarios6.py`, `run_mesurer.py`, `t_reseau3.py`, `mutations6.py`, moteur simulé). Journaux dans `$SP/kitlev6/` : `scenarios-base.log`, `scenarios-cumul-base.log`, `reseau3-base.log`, `mutations.log`, `canary-run.log`, `essai-P1.log`.

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| TW2-1 (réserve) | **levé** (simulé sous Linux ; à confirmer sous Windows) | [V] `etat_reseau` (`mesurer.py`, l. 122-172) : `coupe = not any(essais.values())`, donc **la route par défaut est décisive** (R8 : route seule → « présent »). La connexion TCP au mandataire compte (l. 147-156), ainsi que « Tunnel connection failed » (l. 167 et 171). Aucune route et aucune connexion directe : 407 → présent (R2) ; 403 → présent (R3) ; mandataire réel 200 puis TLS → présent (R4) ; mandataire qui ferme sans répondre → présent (R5) ; qui accepte et se tait → présent en 5,1 s (R6) ; seul `http_proxy` → présent (R9) ; SOCKS du registre → présent (R11) ; réglage sans schéma → présent (R12). Mandataire réglé mais injoignable → coupé (R7, juste) ; rien → coupé (R1). **Aucun cas où un mandataire répond et où la trousse conclut « coupé ».** Mutations MU9, MU9b, MU9c, MU9d et MU4b détectées. La limite du fichier PAC est écrite (LISEZMOI l. 29-30, docstring, fiche). Le message de refus nomme l'interface (S5a, simulé). Restent les cas limites de TW3-2. |
| TW2-2 (réserve) | **levé** pour le faux positif ; voir TW3-1 pour la portée du garde-fou | [V] `CHAMPS_FIXES`, `_textes_libres` et soustraction de `_quadrigrammes_trousse()` (l. 478-518). S7c : vrai résultat contenant `code de sortie 0xC000001D : instruction processeur non prise en charge` et les `LIMITES`, avec une référence faite de phrases fixes (« la priorité donnée à l'application », « non prise en charge », « preuve par coupure contrôlée avant chaque exécution », « 4 fils, priorité normale », « mise en veille ou suspension du poste pendant l'exécution ») → **accepté**. Même phrase fixe dans un champ libre et dans la référence → accepté (c'est un texte de la trousse, rien ne fuit). S12, de bout en bout : les mêmes phrases dans la référence **et** dans le texte produit, avec le code `0xC000001D` imposé → code 0, résultats écrits, **0 fuite** (hors phrases de la trousse), console sans texte. S7b : texte produit ou référence dans un champ libre (nouveau champ, champ imbriqué, liste, majuscules, phrase fixe suivie de 6 mots de la référence) → **5/5 refusés**. MU10e (retour à l'ancien garde-fou) est détectée par S7c et S12. Le message est dans « En cas d'échec » (LISEZMOI l. 137-139) et dans l'erreur elle-même (l. 513-516). |
| TW2-3 (mineur) | **levé** | [V] `attendues` (l. 610) : seules les exécutions du lancement courant entrent dans la synthèse. S10a (`--passages 3`, puis enregistrement ajouté et 2 passages) : `passages_valides 2` (contre 3 avant). S10b (`--fils 2` après 4) : passe A = 2 ; passe B = 2 par réglage, sans les réglages à 4 fils du lancement précédent (5 avant). S10c : passe A en échec après une passe B valide antérieure → `passe_b` vide. S0b : une relance qui réutilise tout donne une synthèse complète. MU11 et MU11b détectées. |
| TW2-4 (mineur) | **levé** | [V] `essai_manuel.py` l. 56-84. S14 (`WHISPER_CLI=/bin/false`) : `valide false`, `erreurs ["code de sortie 0x00000001"]`, `gene null`, aucune note demandée, message « Le relevé n'est pas valide… » à l'écran. S9 : `valide true`, `reseau` relevé, « non ouvert » au lieu de 4. S14b : réseau actif noté (`coupe false`). MU12 et MU12b détectées. |
| TW2-5 (mineur) | **levé** ; restent deux points de rédaction (TW3-3) | [V] LISEZMOI l. 91-101 : consigne liée à l'affichage, 5 identifiants, `cmd` dans la barre d'adresse de l'Explorateur. S15 : `--refaire whisper-turbo` → code 1, « Identifiant inconnu pour --refaire : whisper-turbo. Identifiants : parakeet-v3, canary-180m, whispercpp-turbo, vosk-fr, vosk-small-fr. », rien d'effacé. S15b : « 4 mesure(s) précédente(s) de whispercpp-turbo effacée(s) ». MU13 détectée. |
| TW2-6 (mineur) | **levé** (documentation) ; rédaction à préciser (TW3-3 b) | [V] Étape 3 du mode d'emploi (l. 82-84) et « En cas d'échec » (l. 140-141). |
| TW2-7 (information) | **traité** | [V] `with EmpecherVeille()` entoure tout `main()` (l. 703-705) et le relevé manuel. Un trou de plus de 5 s entre deux relevés compte comme suspension (`surveillance.py` l. 207, 229-232, 253). S16 : arrêt simulé de 6 s → exécution invalide. MU14 détectée. Voir l'information TW3-4. |
| TW2-8 (mineur) | **levé** ; reste une phrase du résumé de M-8 (TW3-1) | [V] Fiche : protocole, points 5 et 6 ; section « Trousse de mesure Windows (point 3 c) » ; `stt-eval/README.md` cite `reechantillonnage.py` ; M-8 désigne « trousse à remettre : commit `f9faa76` », et la trousse y est identique à la tête de branche (voir « Têtes vérifiées »). Le résumé de M-8 dit encore « garde-fou contre toute suite de 4 mots d'un texte ». |
| TW2-9 (information) | **traité** | [V] `preparer.py` l. 37-38 : `r.geturl()` doit commencer par `https://`. S8 (réponse simulée redirigée vers `http://`) : refus, fichier non créé. Redirections réelles de GitHub acceptées (essai n° 7). MU15 détectée. [V, lecture] La requête `http://` est tout de même émise avant le refus ; le contenu n'est pas gardé et l'empreinte protège de toute façon. « non ouvert » : voir TW2-4. |
| TW2-10 (information) | **traité** | [V] 5e ligne de `LIMITES` (l. 100). |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| TW3-1 | mineur | **Garde-fou R-31 après TW2-2 : l'exclusion par nom de champ le rend aveugle à toutes les chaînes d'un vrai résultat.** [V] `CHAMPS_FIXES` (l. 478-481) exclut 17 noms de champ, **à toute profondeur**. `_textes_libres` (l. 484-492) ne compare pas les clés. Sur un vrai résultat, la liste des chaînes examinées est **vide**, avec le moteur simulé (S7b) comme avec Canary réel (essai n° 8). J'ai injecté du texte produit ou de la référence à 13 endroits : `erreurs`, `avertissements`, `note` du corpus, `poste`, `configuration`, `interface`, `libelle`, `instructions_whispercpp`, `limites`, `date`, `mode`, clé de dictionnaire, sous-champ `note` d'un champ libre. **Les 13 sont acceptées** (S7d). **Aucune fuite aujourd'hui** [V] : chacun de ces champs n'est rempli que par la trousse (lecture de `executer`, `preparer_extraits`, `main` et `essai_manuel`) ; S0, S12 et Canary réel ne trouvent aucune suite de 4 mots. Mais une modification future ne serait plus arrêtée, par exemple une ligne du journal d'un moteur ajoutée à `erreurs`. Or la soustraction des suites de la trousse suffit à supprimer les faux positifs essayés. Essai P1 (exclusion réduite à `poste`, clés comparées) : 12/13 injections refusées, S7c et S12 réussis. Le mode d'emploi (l. 18-19 : « Un contrôle refuse d'écrire les résultats si une suite de 4 mots … s'y trouvait ») et le résumé de M-8 (« garde-fou contre toute suite de 4 mots d'un texte ») promettent plus que le code. | Réduire `CHAMPS_FIXES` à `poste`, qui décrit le système, et comparer aussi les clés, en gardant la soustraction des suites de la trousse (P1, essayée). Sinon, écrire dans le mode d'emploi et dans M-8 : « dans les champs libres ; les champs écrits par la trousse elle-même ne sont pas contrôlés ». |
| TW3-2 | information | **Garde-fou réseau : cas limites**, qui ne jouent qu'en l'absence de route par défaut IPv4. [V] (a) R13 : un réglage de mandataire dont le port est invalide (`http://127.0.0.1:99999`) lève `ValueError: Port out of range 0-65535`, non intercepté (l. 153-155 : seulement `OSError` et `TypeError`). `2-mesurer` s'arrête alors sur une trace Python, avant toute mesure et sans risque pour les résultats. (b) R10b : pour un mandataire réglé sans port, l'essai TCP vise 8080 (l. 153) et urllib 443. Un mandataire qui n'écoute que sur 80 donne donc « coupé ». [H] Le réglage manuel de Windows impose un port. (c) [V, lecture] La route n'est cherchée qu'en IPv4 (`AF_INET`, l. 133) : un réseau IPv6 seul, sans mandataire, donnerait « coupé ». | Intercepter `ValueError` ; prendre le port 80 par défaut pour `http://` ; ajouter un essai UDP `AF_INET6` vers `2001:db8::1`. |
| TW3-3 | mineur (documentation) | [V] (a) LISEZMOI l. 29, « la fenêtre nomme la connexion en cause » : le nom n'est donné qu'au démarrage, sous Windows, et seulement si une route par défaut existe. C'est l'interface de cette route, pas l'essai qui a réussi. L'arrêt en cours de mesure (l. 624) ne nomme rien. (b) Étape 3 : « accès direct à Internet (sans mandataire qui demande une identification, …) » laisse croire qu'un mandataire sans identification convient. Or `curl.exe` ne lit aucun réglage de mandataire de Windows, comme le dit la phrase suivante. (c) « Ne touchez à rien tant que la fenêtre affiche « ne touchez à rien » » : cette ligne reste visible au-dessus des suivantes, et la fin de la sonde n'est pas annoncée. (d) La limite du fichier PAC figure au mode d'emploi et dans la fiche, pas dans `limites` des résultats. | (a) « Au démarrage, la fenêtre nomme la carte réseau qui porte la route » ; nommer aussi l'essai réussi. (b) Écrire « sans mandataire ». (c) Afficher « Vous pouvez reprendre le poste » après la sonde au repos. (d) Ajouter la limite du fichier PAC à `limites`. |
| TW3-4 | information [H] | **Trou de surveillance et pagination (TW2-7).** [V] Un trou de plus de 5 s entre deux relevés invalide l'exécution (`surveillance.py` l. 229-232, 253 ; S16). [H, non provoqué] Sur le poste limité à 8 Go, un candidat qui fait paginer fortement le poste pourrait produire de tels trous. L'exécution serait alors marquée « mise en veille ou suspension du poste » et refaite à chaque relance. Le fait à mesurer (le candidat sature la mémoire) apparaîtrait comme une exécution « invalide ». | Enregistrer les trous à part (`suspension_soupconnee_s`) avec `memoire_dispo_min_mo`, et n'invalider que sur l'écart des horloges. Ou bien distinguer les deux cas dans le message. |
| TW3-5 | information | **Liste « non essayé sous Windows » non mise à jour.** [V] Le compte rendu dit « Non essayé sous Windows : inchangé », alors que la relance ajoute du code propre à Windows : `_interface` (PowerShell `Get-NetIPAddress`, l. 108-119) ; veille empêchée aussi pendant la préparation des extraits et le calcul des tailles ; mandataire du registre désormais essayé en TCP (`getproxies_registry`). | Ajouter ces points à la liste de la fiche. |

## Mutations

Détecteurs : mes scénarios (`scenarios6.py`), `t_reseau3.py`, `t_memoire.py` et `t_reech3.py`. Chaque mutation est restaurée par `git checkout --` ; `git status --porcelain` est vide après chacune (32/32).

| Mutation | Fichier | Résultat |
|---|---|---|
| MU1 : texte transcrit et références injectés dans un nouveau champ des résultats, garde-fou actif | `mesurer.py` | **détectée par le garde-fou de la trousse** : code 1, aucun résultat |
| MU1b : même injection, garde-fou désactivé | `mesurer.py` | **détectée** (S0 : fuite de 99 textes dans les résultats) |
| MU1c : garde-fou limité aux positions multiples de 7 | `mesurer.py` | **détectée** (S7) |
| MU2 : contexte ignoré à la reprise | `mesurer.py` | **détectée** (S1, S2, S2b, S6) |
| MU2b : empreinte du contenu retirée de la signature des extraits | `mesurer.py` | **détectée** (S2b) |
| MU2c : mode rapide ou complet retiré du contexte | `mesurer.py` | **détectée** (S1) |
| MU3 : seuil de veille inatteignable | `mesurer.py` | **détectée** (S4, S4b) |
| MU3b : écart des horloges ignoré (seuls les trous comptent) | `surveillance.py` | **détectée** (S4, S4b) |
| MU4 : réseau non recontrôlé avant chaque exécution | `mesurer.py` | **détectée** (S5b : 4 exécutions enregistrées réseau revenu) |
| MU4b : requête HTTPS par le mandataire non comptée | `mesurer.py` | **détectée** (R10 seulement : ailleurs, la connexion TCP au mandataire suffit) |
| MU4c : contrôle du réseau au démarrage retiré | `mesurer.py` | **détectée** (S5a) |
| MU5 : SHA-256 non contrôlé | `preparer.py` | **détectée** (S8 : fichier à 1 bit inversé accepté) |
| MU5b : HTTPS non exigé | `preparer.py` | **détectée** (S8 : adresse `http://` réellement tentée, échec de résolution au lieu du refus) |
| MU6 : lecture du fichier entier en un bloc | `reechantillonnage.py` | **détectée** (pic de 4 580,8 Mo contre 115,8 Mo) |
| MU7 : filtre anti-repliement retiré | `reechantillonnage.py` | **détectée** (`t_reech3`) |
| MU8 : fichiers sensibles hors de `travail/prive` | `commun.py` | **détectée** (S0 : `segments/segments.json` hors de `prive`) |
| MU9 : TW2-1, route par défaut de nouveau non décisive | `mesurer.py` | **détectée** (R8) |
| MU9b : TW2-1, connexion TCP au mandataire non comptée | `mesurer.py` | **détectée** (R5, R6, R9, R11) |
| MU9c : TW2-1, réponse au `CONNECT` (407, 403) non comptée | `mesurer.py` | **détectée** (R10 seulement : ce chemin double le précédent) |
| MU9d : TW2-1, mandataires du poste non lus | `mesurer.py` | **détectée** (R2, R3, R4…) |
| MU10 : TW2-2, sous-arbre `candidats` exclu | `mesurer.py` | **détectée** (S7b) |
| MU10b : TW2-2, soustraction des suites de la trousse retirée | `mesurer.py` | **détectée** (S7c : phrase fixe dans un champ libre refusée) |
| MU10c : TW2-2, listes non parcourues | `mesurer.py` | **détectée** (S7b) |
| MU10d : TW2-2, seul le premier texte comparé (textes produits ignorés) | `mesurer.py` | **détectée** (S7, S7b) |
| MU10e : TW2-2 annulé (comparaison de tout le fichier, ancien garde-fou) | `mesurer.py` | **détectée** (S7c, S12 : faux positif revenu) |
| MU11 : TW2-3, synthèse de nouveau sur tous les fichiers du dossier | `mesurer.py` | **détectée** (S10a : 3 ; S10b : 5) |
| MU11b : TW2-3, exécution réutilisée absente de la synthèse | `mesurer.py` | **détectée** (S0b, S10b) |
| MU12 : TW2-4, relevé manuel toujours valide | `essai_manuel.py` | **détectée** (S14 : notes demandées sans audio transcrit) |
| MU12b : TW2-4, réseau non relevé dans le relevé manuel | `essai_manuel.py` | **détectée** (S9) |
| MU13 : TW2-5, identifiant inconnu de `--refaire` accepté | `mesurer.py` | **détectée** (S15) |
| MU14 : TW2-7, trous de surveillance ignorés | `surveillance.py` | **détectée** (S16) |
| MU15 : TW2-9, redirection vers `http://` acceptée | `preparer.py` | **détectée** (S8) |

**Bilan : 32/32 mutations détectées** (les 16 de la revue précédente et 16 nouvelles).

Non essayée : la suppression de `with EmpecherVeille()`, sans effet hors de Windows.

## Ce qui n'a pas pu être essayé (Windows)

Rien de ce rapport n'a été exécuté sous Windows. Les points propres à cette relance :
- **TW2-1, route et interface** :
  - absence réelle de route par défaut, Wi-Fi coupé ou câble débranché (erreur de `connect` UDP) ;
  - routes gardées par des cartes virtuelles (Hyper-V, WSL, VPN déconnecté, partage de connexion mobile) ;
  - nom de l'interface par `powershell Get-NetIPAddress` (`_interface`) ;
  - lecture de vraies valeurs `ProxyEnable` et `ProxyServer` par `getproxies_registry`.
- **TW2-1, mandataires réels** :
  - authentification NTLM ou Kerberos (407 `Negotiate`) ;
  - fichier PAC ou WPAD (non lu par conception) ;
  - réseau d'entreprise sans passerelle par défaut où seul le mandataire donne accès à Internet.
  
  Les cas 407, 403, 200, mandataire muet, fermé ou SOCKS ont été **simulés** sur la boucle locale.
- **TW2-5** :
  - `2-mesurer.cmd --refaire a,b` : transmission des virgules par `%*` ;
  - `cmd` tapé dans la barre d'adresse de l'Explorateur.
- **TW2-7** :
  - effet de `SetThreadExecutionState` sur tout `main()` ;
  - veille moderne et suspension des applications (DAM) ;
  - comportement de `time.perf_counter` (QueryPerformanceCounter) pendant une suspension ;
  - trous dus à la pagination sur un poste de 8 Go (TW3-4).

  Le trou n'a été que **simulé** (arrêt de 6 s).
- **TW2-4** : relevé manuel avec le vrai `whisper-cli.exe` (arrêt par `TerminateProcess` à l'échéance, runtime Visual C++ absent, code `0xC0000135`).
- **TW2-2** : aucun point propre à Windows (Python pur). Les chaînes de `poste` propres à Windows (édition, CIM, antivirus) sont exclues de la comparaison et n'ont pas été vues.
- **Inchangé depuis la revue précédente** (toujours non essayé) :
  - veille réelle et hibernation, fermeture du capot ;
  - lanceurs `.cmd` (`chcp 65001`, `curl.exe`, `Get-FileHash`, `tar.exe`, `pip --require-hashes`, `errorlevel`, `pause`) ;
  - relevés Windows (`GetSystemTimes`, `GetProcessMemoryInfo`, tables TCP et UDP, `IsProcessorFeaturePresent`, `VerifiedAndReputablePolicyState`, `powercfg` en français, priorité `BELOW_NORMAL`) ;
  - SmartScreen, Contrôle intelligent des applications et antivirus ;
  - `whisper-cli.exe` et ses DLL, `libvosk.dll`, vrais modèles whisper.cpp et Vosk ;
  - décodage MP3 et OGG par le libsndfile de Windows, références en Windows-1252, chemins longs ou accentués ;
  - poste de 8 Go sans AVX-512, option « Mémoire maximale ».

## Vérité du compte rendu

**Conforme [V] :**
- TW2-1 : « route par défaut décisive », « une connexion TCP au mandataire […] ou toute réponse de sa part (y compris `Tunnel connection failed: 407` ou `403`) compte comme « réseau présent » », « faux mandataire local qui répond 407, puis 403 : « réseau présent » » (R2, R3). La limite du fichier PAC est écrite.
- TW2-2 : « ne compare plus que les champs libres », avec les exclusions énumérées ; « une référence contenant « la priorité donnée à l'application des règles » et « non prise en charge » n'empêche plus l'écriture » ; « une fuite dans un champ libre est toujours refusée » (S7b, S7c, S12).
- TW2-3, TW2-4, TW2-5 (« identifiant inconnu refusé »), TW2-6, TW2-7, TW2-9, TW2-10 : conformes aux essais du tableau.
- TW2-8 : sections mises à jour ; M-8 désigne `f9faa76`, identique à la tête de branche pour la trousse.
- Fichiers de la trousse annoncés : les 6 fichiers modifiés de `stt-eval` figurent dans le diff.
- Aucun fichier de l'installateur n'est touché. Aucun binaire, modèle ni audio dans le diff.
- L'essai Canary annoncé (« exécution complète, garde-fou passé, résultats écrits ») est reproduit indépendamment (essai n° 8, sans `--refaire`).
- Horodatages : « LIV-20260929-2345-M reçu » à 23:43Z, pour un déclencheur tiré à 23:42:18Z ; `f9faa76` à 23:52:01Z, `474e4d8` à 23:52:17Z, `e458761` à 23:58:26Z. La relance de la trousse est donc livrée 9 minutes après la réception (constat, sans conséquence sur le contenu vérifié).

**Plus large que le code [V] :**
- Mode d'emploi (l. 18-19) et résumé de M-8 : le garde-fou contrôlerait « toute suite de 4 mots » des résultats. Il ne contrôle en fait que les champs libres, qui ne contiennent aucune chaîne dans un vrai résultat (TW3-1).
- « La fenêtre nomme la connexion en cause » (TW3-3 a).
- « Non essayé sous Windows : inchangé » (TW3-5).

**Non vérifié par moi :**
- le `npm run verify` annoncé par M (code 0, 1 846 tests) et les mutations A1 à D1 : produit, revu par un autre relecteur ;
- l'essai Canary de M lui-même (seulement reproduit).

Aucune mutation n'est annoncée par M pour la trousse.

## Verdict : remettable au propriétaire

Les deux réserves sont levées et vérifiées par exécution sous Linux :
- **TW2-1** : route par défaut décisive, mandataire qui répond (407, 403, 200) ou qui accepte seulement la connexion TCP compté comme « réseau présent ». 12 cas simulés conformes ; aucune conclusion « coupé » quand un mandataire répond ou qu'une route existe.
- **TW2-2** : plus aucun faux positif sur les textes fixes de la trousse, y compris de bout en bout avec le code `0xC000001D` ; une fuite dans un champ libre reste refusée.

Les mineurs TW2-3 à TW2-6 et TW2-8 sont levés, et les informations TW2-7, TW2-9 et TW2-10 sont traitées. Les 32 mutations sont détectées. Toute la chaîne réelle de Canary fonctionne, sans aucun texte dans les résultats ni dans la console.

Les nouveaux points sont mineurs ou informatifs. Le principal est **TW3-1** : le garde-fou R-31 ne voit plus les champs écrits par la trousse, et le mode d'emploi en dit trop. Rien ne fuit aujourd'hui, par construction, ce que les essais vérifient. La correction est à faire dans la relance suivante. La phrase du mode d'emploi, une ligne, peut être corrigée avant la remise si la coordination le juge utile [P].

Rien n'a été vérifié sous Windows (voir la section consacrée). Le choix de remettre la trousse et les réponses aux questions de M-8 reviennent au propriétaire.

## Suites données par la coordination (2026-09-30)

- **Intégration** : la trousse (`f9faa76`, désignée par M-8) entre sur `claude/cool-curie-c6snmd` avec la relance de M,
  comme prototype hors produit ; `npm run verify` sur l’assemblage des cinq branches (migration `sync.0004_origin_at` figée) : vitest 1 869 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 74 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 (un premier passage, lancé pendant les relectures, avait échoué sur 4 délais de préparation de tests hors des chantiers, sans échec d’assertion ; les 4 fichiers passent seuls, 50 sur 50).
- **Remise au propriétaire** : la trousse est **remettable**. Elle sera remise avec la réponse du propriétaire aux
  questions de M-8 (poste représentatif, enregistrements avec l'accord des personnes, transcriptions de référence,
  hôtes). Fait constaté le 2026-09-30 : le poste de travail du propriétaire exige une application signée ; la mesure se
  fera sur un autre poste Windows (EC-01, R-24).
- **Relance suivante de M (trousse)** : **TW3-1** (garde-fou R-31 : exclusion réduite à `poste`, clés comparées, en
  gardant la soustraction des suites de la trousse, proposition P1 essayée ; sinon phrase du mode d'emploi et de M-8
  corrigée), TW3-2 (`ValueError`, port 80 par défaut pour `http://`, route IPv6), TW3-3 (rédaction), TW3-4 (trous de
  surveillance distingués de la veille), TW3-5 (liste « non essayé sous Windows »).
