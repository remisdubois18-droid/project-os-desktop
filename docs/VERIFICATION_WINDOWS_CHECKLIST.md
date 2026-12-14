# Vérification Windows — automatisable, humain, grille de verdict

Mis à jour le 2026-10-17 (chantier CH-V, décision 12B) ; libellés relevés sur `b50cb240`, inchangés à `c1ceb05e`
et à `cbc6e4e1` (version `0.9.0`). Ce document
sépare ce qu'une commande peut juger de ce qu'un humain doit exécuter et juger, puis donne la **grille de verdict** de
la recette humaine. Les actions détaillées, les libellés et les attendus sont dans `docs/VERIFICATION_WINDOWS.md`
(un poste, étapes `H…`) et `docs/VERIFICATION_DEUX_PC.md` (deux postes, étapes `D…`) : ils ne sont pas recopiés ici.
Règles :

- **aucune ligne humaine ne peut être cochée par un script** ; un résultat automatisé vert ne vaut jamais validation
  d'une ligne humaine ;
- « NON FAIT », « NON EXÉCUTÉE » et « PAS DE PARTAGE » ne valent pas PASS : le point reste ouvert ;
- la recette humaine sous Windows 11 (machine virtuelle, compte standard, Office, micro réel, deux postes) **n'a jamais
  été exécutée** à cette date ; elle vient « après la qualification de l'installateur » (12B). Selon la lecture
  proposée dans `VERIFICATION_WINDOWS.md` §2 (point ouvert, à confirmer par le propriétaire), la condition est remplie
  par `644fd500` seulement ; le code a changé depuis, et la recette demandée sur `2a2dde1c` n'a pas démarré
  (facturation du compte GitHub, à régulariser par le propriétaire).

## État au 2026-12-13 (recette QA-01 de l'audit du 2026-12-11)

- **[Résultat vérifié]** Run 49052240207 sur `2d3ef794` (base `main` après la PR 16), portée « tout » : installateur
  construit (`Project-OS-Setup-0.9.0.exe`, 321 Mo, jamais publié), installation silencieuse code 0, `app.asar` installé
  identique au paquet, fusibles fermés (RunAsNode, débogueur Node) contrôlés, désinstallation code 0 et dossier retiré.
  Échecs relevés : essais non portables (chemins `C:\…`, fichiers en lecture seule, encodage de Python, LibreOffice,
  écran simulé, processus enfants), quota d'artefacts du compte, et parcours sur l'application installée impossibles
  par construction (fusible du débogueur fermé, SEC-02).
- **[Résultat vérifié]** Corrections de la PR 17. Les parcours sur l'application installée passent désormais par un
  paquet de recette (`POS_DIST_RECETTE=1`, fusible du débogueur gardé pour Playwright seulement, installé par-dessus,
  jamais diffusé) ; le paquet diffusé reste contrôlé fusibles fermés. Second passage ciblé (run 49091485208, 34 fichiers
  corrigés et témoins) : 888 réussis, 56 ignorés, 4 échecs, corrigés ensuite et repassés sous Windows (run 49109701113 :
  les 3 fichiers et les témoins des composants, 0 échec).
- **[Point ouvert]** Parcours de bout en bout et parcours sur l'application installée : les corrections ne sont
  prouvées que sous Linux ; seul un passage complet (portée « tout ») les rejoue sous Windows. Parcours
  `connectors-reinitialiser-comparaison` (message « coffre remplacé » non affiché sous Windows) : cause non établie, à
  observer en H8.
- **[Limites connues]** Le paquet diffusé (fusibles fermés) n'est plus parcouru de bout en bout sous Windows : il est
  contrôlé (fusibles, contenu, `app.asar` identique), les parcours tournent sur le paquet de recette. La relecture
  indépendante des PDF par Poppler (`mandat-doc-i`) est ignorée là où `pdfinfo` manque, donc sous Windows. Le parcours
  `mandat-b4` du dossier de séance ne se joue qu'avec LibreOffice (seconde passe). La taille d'écran 1440×900 du runner
  est demandée par `Set-DisplayResolution` ; si l'image la refuse, l'étape l'écrit au journal et les parcours tournent
  dans la taille par défaut.
- **[Décision confirmée]** D-313 (V1 sans travail en équipe) : les étapes à deux postes D1–D20 et le jeton copié (H9)
  n'ont plus d'objet ; reste l'échange de projet par fichier entre deux postes (prêt, reprise, dépôt).

## a) Automatisable

| Point | Où et comment | Dernier résultat consigné | Limite honnête |
|---|---|---|---|
| Recette hébergée Windows | `.github/workflows/recette-windows.yml`, lancée par un commit de `.github/recette-windows.demande.json` (`cost_authorized: true` = accord du propriétaire, exécution facturable) ; étendues `tests`, `e2e-sources`, `installateur`, `tout` | run 38980506888 sur `644fd500` (2026-10-17), **réussi**, les trois jobs (lu par l'API, fin des journaux) : tests sous Node 4 485 réussis, 211 ignorés, 0 échec ; rejeu sous le Node d'Electron 72 réussis, 1 ignoré ; e2e sur les sources 137 réussis, 5 ignorés ; installateur, installation silencieuse, e2e sur l'application installée 132 réussis, 10 ignorés ; désinstallation code 0, exécutable absent ensuite (autres traces non contrôlées). Avant : run 38973630195 sur `b50cb240`, en échec (1 essai, `hosting.test.ts`, corrigé par `9f123cb5`). Après : run 38986356989 sur `2a2dde1c` non démarré (facturation du compte GitHub) ; le code a changé après `644fd500` (`VERIFICATION_WINDOWS.md` §2) | Windows Server 2022, compte administrateur ; dialogues natifs et ouverture dans l'éditeur remplacés, micro simulé, moteur de transcription factice, deux instances d'un même poste (`VERIFICATION_WINDOWS.md` §2) |
| Qualification X4 des extensions | `.github/workflows/qualification-extensions-windows.yml` → `scripts/windows/qualify-extensions.ps1` (compte standard jetable sur `windows-2022`), run 38873814039 | 27 parcours fonctionnels réussis ; 10 cas natifs non testés ; activation sous Windows fermée | hors de la recette humaine (`chantiers/CORR-WIN-X4.md`) |
| Types, frontières, chevauchements | `npm.cmd run typecheck`, `npm.cmd run lint:boundaries`, `npm.cmd run lint:overlaps` | job `tests` (types, frontières) | ne prouvent pas le comportement |
| Licences des dépendances | `npm.cmd run licenses` | — | contrôle la liste, pas la conformité juridique |
| Matrice des formats | `npm.cmd run formats:matrice` | — | déclaration : ne prouve ni l'ouverture ni l'absence de réparation dans Office |
| Tests unitaires et d'intégration | `npm.cmd test` | job `tests` ; sous Linux sur `1ddaf658` : 4 627 réussis, 95 ignorés, 1 échec environnemental connu (preuve ODB réelle absente) | dont `collaboration-l7-preuve.test.ts` en boucle locale |
| Parcours e2e | `npm.cmd run test:e2e` ; sur l'application installée : `PROJECT_OS_E2E_EXECUTABLE` | jobs `e2e-sources`, `installateur` | mêmes limites que la recette hébergée |
| Chaîne complète sur un poste Windows de développement | `powershell -ExecutionPolicy Bypass -File scripts\windows\verifier-windows.ps1 -CompteJetable -RevisionAttendue <SHA>` | dernière exécution par un agent : `docs/qualite/recette-windows-2026-10-05-*` (historique) | installe dans le compte qui l'exécute : compte jetable ou machine virtuelle dédiée seulement |
| Construction de l'installateur | `npm.cmd run fetch:local-stt` puis `npm.cmd run dist:win` (ou Linux + Wine, `VERIFICATION_WINDOWS.md`, annexe B) | job `installateur` (installateur jamais publié) | construction ≠ exécution prouvée ; l'installateur de la recette humaine est reconstruit à part : son lien avec le job hébergé passe par l'empreinte d'`app.asar` (`VERIFICATION_WINDOWS.md` H1.10), sinon il n'est pas établi |
| Contrôle du paquet (fusibles, contenu, moteur présent) | `node scripts/check-package.mjs release/win-unpacked` | job `installateur` | présence des fichiers du moteur, pas leur fonctionnement |
| Captures du guide | `node scripts/check-captures.mjs`, `node docs/guide/verifier-guide.mjs` | — | ne juge pas le contenu (`docs/guide/CAPTURES_A_RELIRE.md`) |

## b) Humain obligatoire

| Point | Pourquoi l'automatisation ne peut pas le juger | Étapes |
|---|---|---|
| Installateur sur Windows 11, compte standard | pages de l'installateur, SmartScreen ou Smart App Control (installateur non signé, 7A), absence d'élévation, raccourcis, réinstallation : jamais vus par l'installation silencieuse | H1, H13 |
| Compte standard et droits NTFS | le runner est administrateur ; la forme des droits d'un poste ordinaire reste à relever (`securite/SEC102_ACL_NTFS.md`) | H2.6, H2.7, D5 |
| Chemins longs sur un Windows par défaut | `LongPathsEnabled` d'un poste ordinaire ; messages réels | H2.8–H2.10 |
| Word, Excel, PowerPoint réels | aucun Office dans les exécutions hébergées ; ouverture sans réparation, marqueur surligné, formule et gras conservés, métadonnées, verrou de l'éditeur, version en lecture seule | H3, H4, H5 |
| Micro réel | micro simulé par un fichier ; icône du micro de Windows, réglages de confidentialité, écoute | H6 |
| Transcription locale mesurée en français | le moteur réel ne tourne dans aucune exécution hébergée ; qualité, vitesse, mémoire, impact bureautique ; choix du modèle par le propriétaire (R-34) | H7, annexe A |
| Coffre de Windows sur un compte standard | DPAPI vérifié pour le compte du runner seulement ; persistance après relance, `secrets.json` sans clé en clair | H8 |
| ~~Historique du presse-papiers (Win+V)~~ | retiré par D-313 : le jeton d'équipe copié n'existe plus | ~~H9~~ |
| Dialogues natifs | remplacés dans les e2e | H10 |
| Échange de projet par fichier entre deux postes réels | prêt, reprise et dépôt d'un projet par fichier copié d'un poste à l'autre (clé USB, partage) : un seul poste dans la recette hébergée ; étapes à écrire (point ouvert) | — |
| Écran réel, second écran ou vidéoprojecteur | la recette hébergée simule l'écran (1440×900 imposé au runner, affichage de séance simulé) ; échelle d'affichage de Windows (125 %, 150 %) et vrai second écran jamais vus | H10 (à compléter) |
| SmartScreen, antivirus, premier lancement | installateur non signé (SEC-04) : avertissement de Windows, éventuelle quarantaine de Defender, comportement au premier lancement | H1 |
| Lecteur réseau, mise à jour d'un espace ancien, classeur synchronisé et agenda ICS dans un agenda réel | matériel, logiciels ou données que la recette hébergée n'a pas | H11, H12, H4.7, H4.8 |
| Captures du guide | lisibilité, cadrage, exactitude | `docs/guide/CAPTURES_A_RELIRE.md` |

## c) Grille de verdict — ordre réel d'exécution

Prérequis : condition de 12B remplie (`VERIFICATION_WINDOWS.md` §2, point ouvert) ; installateur de cette révision et
son empreinte (`VERIFICATION_WINDOWS.md` §3, point 8) ; aucune version antérieure sur le poste, ou espaces copiés et
fermés d'abord (§3, point 4). Une ligne par groupe d'étapes ; le détail (action, attendu, à noter, en cas d'écart) est
dans le document cité.

| # | Étapes | Ce qui doit être vrai pour PASS | Verdict |
|---|---|---|---|
| 1 | §3 (préparation) | compte « recette » non administrateur ; aucune version antérieure (ou espaces copiés et fermés d'abord) ; Documents non sauvegardé par OneDrive (ou noté) ; build de Windows, Office, micro, empreinte de l'installateur relevés | ☐ PASS ☐ FAIL |
| 2 | H1.1–H1.10 | installation pour l'utilisateur courant sans élévation ; raccourcis ; « Project OS 0.9.0 » ; instance unique ; avertissement de réinstallation ; empreinte d'`app.asar` installé relevée (un écart de rapprochement est noté, il ne fait pas FAIL) | ☐ PASS ☐ FAIL |
| 3 | H2.1–H2.5 | espace créé, menu « Complet », projet et action, réouverture après fermeture complète | ☐ PASS ☐ FAIL |
| 4 | H2.6–H2.7 | droits NTFS : compte et SYSTEM seulement ; badge « Trousseau du système » | ☐ PASS ☐ FAIL |
| 5 | H2.8–H2.10 | chemins longs et accentués : réussite ou refus lisible, jamais « Erreur interne inattendue » | ☐ PASS ☐ FAIL |
| 6 | H3.1–H3.11 | Word sans réparation ; marqueur surligné ; v2 « Modifiée hors application » ; v1 en consultation ; modèle générique sans auteur ni société | ☐ PASS ☐ FAIL |
| 7 | H3.12–H3.13 | `.dotx` et `.odt` | ☐ PASS ☐ FAIL ☐ NON FAIT |
| 8 | H4.1–H4.6 | Excel sans réparation ; formule et gras conservés ; exports ; remplacement confirmé par Windows | ☐ PASS ☐ FAIL |
| 9 | H4.7–H4.8 | classeur synchronisé, formule jamais remplacée ; échéance en journée entière dans un agenda réel | ☐ PASS ☐ FAIL ☐ NON FAIT |
| 10 | H5.1 | PowerPoint sans réparation | ☐ PASS ☐ FAIL ☐ NON FAIT |
| 11 | H6.1–H6.12 | rien sans accord ; indicateur ; pause muette à l'écoute ; abandon ; capture interrompue conservée ; accord retiré | ☐ PASS ☐ FAIL |
| 12 | H7.1–H7.9 | auto-test réussi ; transcription **réseau coupé** ; mesures de l'annexe A remplies | ☐ PASS ☐ FAIL |
| 13 | H7.10 | décision du propriétaire sur le modèle, écrite et datée | ☐ FAITE ☐ NON FAITE |
| 14 | H8.1–H8.5 | clé jamais réaffichée ; conservée après relance ; absente en clair de `secrets.json` ; effacée | ☐ PASS ☐ FAIL |
| ~~15~~ | ~~H9.1–H9.9~~ (retiré, D-313) | jeton collé après « Copier le jeton » puis effacé à la fermeture de la fenêtre, par le bouton (H9.5) comme d'elle-même vers 60 s après l'émission (H9.7) ; texte copié ensuite jamais effacé (H9.6) ; constat Win+V noté ; jeton révoqué | ☐ PASS ☐ FAIL |
| 16 | H10.1–H10.7 | dialogues natifs observés et notés | ☐ PASS ☐ FAIL |
| 17 | H11 | lecteur réseau et reprise | ☐ PASS ☐ FAIL ☐ PAS DE PARTAGE |
| 18 | H12 | mise à jour d'une copie d'espace ancien | ☐ PASS ☐ FAIL ☐ NON FAIT |
| 19 | H13.1–H13.3 | désinstallation sans élévation, espaces conservés, réinstallation | ☐ PASS ☐ FAIL |
| ~~20~~ | ~~D1–D7~~ (retiré, D-313) | deux postes : HTTPS épinglé (deux refus puis jonction), écritures dans les deux sens | ☐ PASS ☐ FAIL |
| ~~21~~ | ~~D8~~ (retiré, D-313) | conflit de champ présenté et arbitré | ☐ PASS ☐ FAIL |
| ~~22~~ | ~~D9–D12~~ (retiré, D-313) | invitée limitée à sa réunion ; pièce jointe identique ; brouillon : deux sections écrites l'une après l'autre (B synchronisé avant d'écrire) présentes sur les deux postes, sans refus ; écritures concurrentes : une ligne refusée de plus au journal de B (`meetings.saveMinutesDraft`), rien d'écrasé de part et d'autre (la fusion à trois voies n'est pas jugée ici : `VERIFICATION_DEUX_PC.md` D11) | ☐ PASS ☐ FAIL |
| ~~23~~ | ~~D13–D14~~ (retiré, D-313) | hors ligne puis reprise ; point arrêté puis relancé à la même adresse | ☐ PASS ☐ FAIL |
| ~~24~~ | ~~D15~~ (retiré, D-313) | horloge décalée | ☐ PASS ☐ FAIL ☐ NON FAIT |
| ~~25~~ | ~~D16–D18~~ (retiré, D-313) | transcription et audio partagés ; conservation et arrêt | ☐ PASS ☐ FAIL |
| ~~26~~ | ~~D19~~ (retiré, D-313) | propositions publiées en équipe | ☐ PASS ☐ FAIL ☐ NON EXÉCUTÉE |
| ~~27~~ | ~~D20~~ (retiré, D-313) | refus sans la capacité, puis sortie de l'équipe | ☐ PASS ☐ FAIL |
| 29 | échange par fichier | projet prêté sur un poste, repris sur l'autre, puis déposé : contenu identique, aucun reste | ☐ PASS ☐ FAIL ☐ NON FAIT |
| 28 | `docs/guide/CAPTURES_A_RELIRE.md` | chaque capture jugée lisible, cadrée, exacte | ☐ PASS ☐ FAIL |

**Transmettre à la coordination** : cette grille remplie (date, révision, empreinte de l'installateur, build de
Windows) ; pour chaque FAIL, le numéro d'étape, le message exact et une capture ; les notes des colonnes « À noter »
(en particulier H1.1, H1.3, H1.10, H2.1, H2.6, H2.8, H3.7, H4.3, H6.7, H7, H9.7, H9.8, D3, D5, D10, D12) ; l'annexe A
remplie et la décision H7.10. Un FAIL bloque la conclusion « vérifié sous Windows » pour les UC concernés ; la coordination met `STATUS.md` à
jour d'après les résultats réels.
